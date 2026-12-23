import json
import uuid
from functools import lru_cache

import jwt
from django.conf import settings
from django.contrib.auth.models import User
from django.core import signing
from django.db import connection, transaction
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from .models import LeaveBalance, LeaveType, Profile


@lru_cache(maxsize=4)
def _jwks_client(url):
    return jwt.PyJWKClient(url)


class DjangoAdminTokenAuthentication(BaseAuthentication):
    keyword = b"django-admin"

    def authenticate_header(self, request):
        return "Django-Admin"

    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != self.keyword:
            return None
        if len(parts) != 2:
            raise AuthenticationFailed("Use a valid administrator access token.")

        try:
            payload = signing.loads(
                parts[1].decode("utf-8"),
                salt="leave.django-admin-api",
                max_age=settings.DJANGO_ADMIN_API_TOKEN_MAX_AGE,
            )
            user_id = payload["user_id"]
        except (signing.BadSignature, KeyError, TypeError, UnicodeDecodeError):
            raise AuthenticationFailed("The administrator access token is invalid or expired.")

        user = User.objects.filter(
            pk=user_id,
            is_active=True,
            is_staff=True,
            is_superuser=True,
        ).first()
        if user is None:
            raise AuthenticationFailed("The administrator account is no longer active.")
        return user, None


class SupabaseJWTAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        parts = get_authorization_header(request).split()
        if not parts:
            return None
        if len(parts) != 2 or parts[0].lower() != b"bearer":
            raise AuthenticationFailed("Use a valid Bearer access token.")
        if not settings.SUPABASE_URL:
            raise AuthenticationFailed("Supabase authentication is not configured.")

        token = parts[1].decode("utf-8")
        try:
            claims = self._decode_token(token)
            subject = uuid.UUID(claims["sub"])
        except (jwt.InvalidTokenError, jwt.PyJWKClientError, KeyError, ValueError):
            raise AuthenticationFailed("The Supabase access token is invalid or expired.")
        if claims.get("role") != "authenticated":
            raise AuthenticationFailed("A user access token is required.")

        email = claims.get("email", "")
        metadata = claims.get("user_metadata") or {}
        full_name = metadata.get("full_name") or metadata.get("name", "")
        position = metadata.get("position")
        if position is None:
            position = ""
        elif not isinstance(position, str):
            raise AuthenticationFailed("The account position is invalid.")
        else:
            position = position.strip()
            if len(position) > 120:
                raise AuthenticationFailed("Position must be 120 characters or fewer.")
        name_parts = full_name.strip().split(maxsplit=1) if isinstance(full_name, str) else []
        with transaction.atomic():
            user, created = User.objects.get_or_create(
                username=f"supabase_{subject.hex}",
                defaults={
                    "email": email,
                    "first_name": name_parts[0] if name_parts else "",
                    "last_name": name_parts[1] if len(name_parts) > 1 else "",
                },
            )
            if created:
                user.set_unusable_password()
                user.save(update_fields=["password"])
            if not user.is_active:
                raise AuthenticationFailed("This account has been deactivated.")
            changed_fields = []
            if email and user.email != email:
                user.email = email
                changed_fields.append("email")
            if name_parts and user.first_name != name_parts[0]:
                user.first_name = name_parts[0]
                changed_fields.append("first_name")
            if len(name_parts) > 1 and user.last_name != name_parts[1]:
                user.last_name = name_parts[1]
                changed_fields.append("last_name")
            if changed_fields:
                user.save(update_fields=changed_fields)

            profile, _ = Profile.objects.get_or_create(
                user=user,
                defaults={"position": position},
            )
            if position and profile.position != position:
                profile.position = position
                profile.save(update_fields=["position"])
            if profile.supabase_user_id is None:
                profile.supabase_user_id = subject
                profile.save(update_fields=["supabase_user_id"])
            elif profile.supabase_user_id != subject:
                raise AuthenticationFailed("This account is linked to a different identity.")

            for leave_type in LeaveType.objects.filter(is_active=True):
                LeaveBalance.objects.get_or_create(
                    user=user,
                    leave_type=leave_type,
                    defaults={"days_remaining": leave_type.days_per_year},
                )

            if settings.SUPABASE_RLS_ENABLED and connection.vendor == "postgresql":
                with connection.cursor() as cursor:
                    cursor.execute("SET LOCAL ROLE authenticated")
                    cursor.execute(
                        "SELECT set_config('request.jwt.claim.sub', %s, true)",
                        [str(subject)],
                    )
                    cursor.execute(
                        "SELECT set_config('request.jwt.claims', %s, true)",
                        [
                            json.dumps(
                                {
                                    "sub": str(subject),
                                    "role": "authenticated",
                                    "aud": "authenticated",
                                }
                            )
                        ],
                    )
                    cursor.execute(
                        "SELECT set_config('request.jwt.claim.role', %s, true)",
                        ["authenticated"],
                    )

        return user, token

    @staticmethod
    def _decode_token(token):
        issuer = f"{settings.SUPABASE_URL}/auth/v1"
        header = jwt.get_unverified_header(token)
        algorithm = header.get("alg")

        if algorithm == "HS256":
            if not settings.SUPABASE_JWT_SECRET:
                raise jwt.InvalidTokenError("Legacy Supabase JWT secret is not configured.")
            key = settings.SUPABASE_JWT_SECRET
        elif algorithm in {"ES256", "RS256", "EdDSA"}:
            jwks_url = f"{settings.SUPABASE_URL}/auth/v1/.well-known/jwks.json"
            key = _jwks_client(jwks_url).get_signing_key_from_jwt(token).key
        else:
            raise jwt.InvalidAlgorithmError("Unsupported Supabase JWT signing algorithm.")

        return jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=issuer,
        )
