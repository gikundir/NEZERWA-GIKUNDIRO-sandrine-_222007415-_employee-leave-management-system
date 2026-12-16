from django.db import migrations


POSTGRESQL_SETUP = (
    """
    CREATE OR REPLACE FUNCTION public.leave_current_user_id()
    RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
        SELECT user_id
        FROM public.leave_profile
        WHERE supabase_user_id =
            NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
        LIMIT 1
    $$;
    """,
    """
    CREATE OR REPLACE FUNCTION public.leave_current_role()
    RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
        SELECT role
        FROM public.leave_profile
        WHERE supabase_user_id =
            NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
        LIMIT 1
    $$;
    """,
    """
    CREATE OR REPLACE FUNCTION public.leave_can_manage_user(target_user_id bigint)
    RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
        SELECT
            public.leave_current_role() = 'admin'
            OR EXISTS (
                SELECT 1
                FROM public.leave_profile
                WHERE user_id = target_user_id
                    AND manager_id = public.leave_current_user_id()
            )
    $$;
    """,
    """
    CREATE OR REPLACE FUNCTION public.leave_submit_request(
        p_leave_type_id bigint,
        request_start date,
        request_end date,
        request_reason text
    )
    RETURNS TABLE(result text, created_request_id bigint)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
        actor_id bigint := public.leave_current_user_id();
        available_days integer;
        pending_days integer;
        requested_days integer;
        leave_type_name text;
    BEGIN
        IF actor_id IS NULL THEN
            RETURN QUERY SELECT 'not_authenticated'::text, NULL::bigint;
            RETURN;
        END IF;
        IF request_start < current_date THEN
            RETURN QUERY SELECT 'past_date'::text, NULL::bigint;
            RETURN;
        END IF;
        IF request_end < request_start
            OR request_reason IS NULL
            OR length(trim(request_reason)) < 1
        THEN
            RETURN QUERY SELECT 'invalid_request'::text, NULL::bigint;
            RETURN;
        END IF;
        SELECT name INTO leave_type_name
        FROM public.leave_leavetype
        WHERE id = p_leave_type_id AND is_active;
        IF NOT FOUND THEN
            RETURN QUERY SELECT 'invalid_leave_type'::text, NULL::bigint;
            RETURN;
        END IF;

        SELECT COUNT(*)::integer
        INTO requested_days
        FROM generate_series(
            request_start::timestamp,
            request_end::timestamp,
            interval '1 day'
        ) AS calendar(day)
        WHERE EXTRACT(ISODOW FROM calendar.day) < 6
            AND NOT EXISTS (
                SELECT 1
                FROM public.leave_holiday AS holiday
                WHERE holiday.date = calendar.day::date
            );
        IF requested_days < 1 THEN
            RETURN QUERY SELECT 'no_working_days'::text, NULL::bigint;
            RETURN;
        END IF;

        SELECT days_remaining
        INTO available_days
        FROM public.leave_leavebalance
        WHERE user_id = actor_id
            AND leave_type_id = p_leave_type_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RETURN QUERY SELECT 'no_balance'::text, NULL::bigint;
            RETURN;
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.leave_leaverequest
            WHERE user_id = actor_id
                AND status IN ('pending', 'approved')
                AND start_date <= request_end
                AND end_date >= request_start
        ) THEN
            RETURN QUERY SELECT 'overlap'::text, NULL::bigint;
            RETURN;
        END IF;

        SELECT COALESCE(SUM(days), 0)::integer
        INTO pending_days
        FROM public.leave_leaverequest
        WHERE user_id = actor_id
            AND leave_type_id = p_leave_type_id
            AND status = 'pending';
        IF requested_days > available_days - pending_days THEN
            RETURN QUERY SELECT 'insufficient_balance'::text, NULL::bigint;
            RETURN;
        END IF;

        INSERT INTO public.leave_leaverequest (
            user_id, leave_type_id, start_date, end_date, days, reason, status,
            manager_comment, created_at, updated_at
        )
        VALUES (
            actor_id, p_leave_type_id, request_start, request_end,
            requested_days, trim(request_reason), 'pending', '', now(), now()
        )
        RETURNING id INTO created_request_id;

        INSERT INTO public.leave_notification (user_id, title, message, created_at)
        VALUES (
            actor_id,
            'Leave request submitted',
            format(
                'Your %s request for %s working days was submitted.',
                leave_type_name,
                requested_days
            ),
            now()
        );
        INSERT INTO public.leave_auditlog (
            actor_id, action, target_type, target_id, details, created_at
        )
        VALUES (
            actor_id,
            'leave_request.submitted',
            'leave_request',
            created_request_id::text,
            jsonb_build_object('days', requested_days),
            now()
        );

        RETURN QUERY SELECT 'ok'::text, created_request_id;
    END;
    $$;
    """,
    """
    CREATE OR REPLACE FUNCTION public.leave_review_request(
        request_id bigint,
        decision text,
        review_comment text
    )
    RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $$
    DECLARE
        target_user_id bigint;
        target_leave_type_id bigint;
        requested_days integer;
        current_status text;
        next_status text;
        leave_type_name text;
        actor_id bigint := public.leave_current_user_id();
    BEGIN
        SELECT user_id, leave_type_id, days, status
        INTO target_user_id, target_leave_type_id, requested_days, current_status
        FROM public.leave_leaverequest
        WHERE id = request_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RETURN 'not_found';
        END IF;
        IF current_status <> 'pending' THEN
            RETURN 'not_pending';
        END IF;
        IF actor_id IS NULL THEN
            RETURN 'forbidden';
        END IF;
        IF decision IS NULL OR decision NOT IN ('approve', 'reject') THEN
            RETURN 'invalid_decision';
        END IF;
        IF COALESCE(public.leave_current_role(), '') <> 'admin'
            AND NOT EXISTS (
                SELECT 1
                FROM public.leave_profile
                WHERE user_id = target_user_id
                    AND manager_id = actor_id
            )
        THEN
            RETURN 'forbidden';
        END IF;

        SELECT name INTO leave_type_name
        FROM public.leave_leavetype
        WHERE id = target_leave_type_id;

        IF decision = 'approve' THEN
            next_status := 'approved';
            UPDATE public.leave_leavebalance
            SET days_remaining = days_remaining - requested_days
            WHERE user_id = target_user_id
                AND leave_type_id = target_leave_type_id
                AND days_remaining >= requested_days;
            IF NOT FOUND THEN
                RETURN 'insufficient_balance';
            END IF;
        ELSE
            next_status := 'rejected';
        END IF;

        UPDATE public.leave_leaverequest
        SET status = next_status,
            manager_comment = COALESCE(review_comment, ''),
            reviewed_by_id = actor_id,
            reviewed_at = now(),
            updated_at = now()
        WHERE id = request_id;

        INSERT INTO public.leave_notification (user_id, title, message, created_at)
        VALUES (
            target_user_id,
            format('Leave request %s', next_status),
            format('Your %s request was %s.', leave_type_name, next_status),
            now()
        );
        INSERT INTO public.leave_auditlog (
            actor_id, action, target_type, target_id, details, created_at
        )
        VALUES (
            actor_id,
            format('leave_request.%s', next_status),
            'leave_request',
            request_id::text,
            jsonb_build_object('comment', COALESCE(review_comment, '')),
            now()
        );

        RETURN 'ok';
    END;
    $$;
    """,
    "REVOKE ALL ON FUNCTION public.leave_current_user_id() FROM PUBLIC;",
    "REVOKE ALL ON FUNCTION public.leave_current_role() FROM PUBLIC;",
    "REVOKE ALL ON FUNCTION public.leave_can_manage_user(bigint) FROM PUBLIC;",
    "REVOKE ALL ON FUNCTION public.leave_review_request(bigint, text, text) FROM PUBLIC;",
    "REVOKE ALL ON FUNCTION public.leave_submit_request(bigint, date, date, text) FROM PUBLIC;",
    "GRANT EXECUTE ON FUNCTION public.leave_current_user_id() TO authenticated;",
    "GRANT EXECUTE ON FUNCTION public.leave_current_role() TO authenticated;",
    "GRANT EXECUTE ON FUNCTION public.leave_can_manage_user(bigint) TO authenticated;",
    "GRANT EXECUTE ON FUNCTION public.leave_review_request(bigint, text, text) TO authenticated;",
    "GRANT EXECUTE ON FUNCTION public.leave_submit_request(bigint, date, date, text) TO authenticated;",
    """
    REVOKE ALL ON TABLE
        public.auth_user,
        public.leave_profile,
        public.leave_department,
        public.leave_leavetype,
        public.leave_leavebalance,
        public.leave_leaverequest,
        public.leave_holiday,
        public.leave_notification,
        public.leave_auditlog,
        public.auth_group,
        public.auth_group_permissions,
        public.auth_permission,
        public.auth_user_groups,
        public.auth_user_user_permissions,
        public.django_admin_log,
        public.django_content_type,
        public.django_migrations,
        public.django_session
    FROM PUBLIC, anon, authenticated;
    """,
    """
    GRANT SELECT (
        id, last_login, is_superuser, username, first_name, last_name,
        email, is_staff, is_active, date_joined
    ) ON public.auth_user TO authenticated;
    """,
    "GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_profile TO authenticated;",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_department TO authenticated;",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_leavetype TO authenticated;",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_leavebalance TO authenticated;",
    "GRANT SELECT ON public.leave_leaverequest TO authenticated;",
    "GRANT UPDATE (is_active) ON public.auth_user TO authenticated;",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON public.leave_holiday TO authenticated;",
    "GRANT SELECT, INSERT, UPDATE ON public.leave_notification TO authenticated;",
    "GRANT SELECT, INSERT ON public.leave_auditlog TO authenticated;",
    """
    GRANT USAGE, SELECT ON SEQUENCE
        public.leave_profile_id_seq,
        public.leave_department_id_seq,
        public.leave_leavetype_id_seq,
        public.leave_leavebalance_id_seq,
        public.leave_leaverequest_id_seq,
        public.leave_holiday_id_seq,
        public.leave_notification_id_seq,
        public.leave_auditlog_id_seq
    TO authenticated;
    """,
    """
    REVOKE ALL ON SEQUENCE
        public.auth_group_id_seq,
        public.auth_permission_id_seq,
        public.auth_user_id_seq,
        public.django_admin_log_id_seq,
        public.django_content_type_id_seq
    FROM PUBLIC, anon, authenticated;
    """,
    "ALTER TABLE public.auth_user ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_profile ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_department ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_leavetype ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_leavebalance ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_leaverequest ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_holiday ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_notification ENABLE ROW LEVEL SECURITY;",
    "ALTER TABLE public.leave_auditlog ENABLE ROW LEVEL SECURITY;",
    """
    CREATE POLICY leave_auth_user_read ON public.auth_user
    FOR SELECT TO authenticated
    USING (
        id = public.leave_current_user_id()
        OR public.leave_can_manage_user(id)
    );
    """,
    """
    CREATE POLICY leave_auth_user_admin_update ON public.auth_user
    FOR UPDATE TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_profile_read ON public.leave_profile
    FOR SELECT TO authenticated
    USING (
        user_id = public.leave_current_user_id()
        OR manager_id = public.leave_current_user_id()
        OR public.leave_current_role() = 'admin'
    );
    """,
    """
    CREATE POLICY leave_profile_admin_write ON public.leave_profile
    FOR ALL TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_department_read ON public.leave_department
    FOR SELECT TO authenticated
    USING (true);
    """,
    """
    CREATE POLICY leave_department_admin_write ON public.leave_department
    FOR ALL TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_type_read ON public.leave_leavetype
    FOR SELECT TO authenticated
    USING (is_active OR public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_type_admin_write ON public.leave_leavetype
    FOR ALL TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_balance_read ON public.leave_leavebalance
    FOR SELECT TO authenticated
    USING (
        user_id = public.leave_current_user_id()
        OR public.leave_can_manage_user(user_id)
    );
    """,
    """
    CREATE POLICY leave_balance_admin_write ON public.leave_leavebalance
    FOR ALL TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_request_read ON public.leave_leaverequest
    FOR SELECT TO authenticated
    USING (
        user_id = public.leave_current_user_id()
        OR public.leave_can_manage_user(user_id)
    );
    """,
    """
    CREATE POLICY leave_request_insert ON public.leave_leaverequest
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = public.leave_current_user_id()
        AND status = 'pending'
    );
    """,
    """
    CREATE POLICY leave_request_review ON public.leave_leaverequest
    FOR UPDATE TO authenticated
    USING (
        public.leave_current_role() = 'admin'
        OR EXISTS (
            SELECT 1
            FROM public.leave_profile
            WHERE user_id = leave_leaverequest.user_id
                AND manager_id = public.leave_current_user_id()
        )
    )
    WITH CHECK (
        public.leave_current_role() = 'admin'
        OR EXISTS (
            SELECT 1
            FROM public.leave_profile
            WHERE user_id = leave_leaverequest.user_id
                AND manager_id = public.leave_current_user_id()
        )
    );
    """,
    """
    CREATE POLICY leave_holiday_read ON public.leave_holiday
    FOR SELECT TO authenticated
    USING (true);
    """,
    """
    CREATE POLICY leave_holiday_admin_write ON public.leave_holiday
    FOR ALL TO authenticated
    USING (public.leave_current_role() = 'admin')
    WITH CHECK (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_notification_read ON public.leave_notification
    FOR SELECT TO authenticated
    USING (user_id = public.leave_current_user_id());
    """,
    """
    CREATE POLICY leave_notification_insert ON public.leave_notification
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = public.leave_current_user_id()
        OR public.leave_current_role() = 'admin'
        OR (
            public.leave_current_role() = 'manager'
            AND public.leave_can_manage_user(user_id)
        )
    );
    """,
    """
    CREATE POLICY leave_notification_update ON public.leave_notification
    FOR UPDATE TO authenticated
    USING (
        user_id = public.leave_current_user_id()
        OR public.leave_current_role() = 'admin'
    )
    WITH CHECK (
        user_id = public.leave_current_user_id()
        OR public.leave_current_role() = 'admin'
    );
    """,
    """
    CREATE POLICY leave_audit_read ON public.leave_auditlog
    FOR SELECT TO authenticated
    USING (public.leave_current_role() = 'admin');
    """,
    """
    CREATE POLICY leave_audit_insert ON public.leave_auditlog
    FOR INSERT TO authenticated
    WITH CHECK (actor_id = public.leave_current_user_id());
    """,
)


def enable_rls(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        for statement in POSTGRESQL_SETUP:
            cursor.execute(statement)


def disable_rls(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    statements = (
        "DROP POLICY IF EXISTS leave_auth_user_read ON public.auth_user;",
        "DROP POLICY IF EXISTS leave_auth_user_admin_update ON public.auth_user;",
        "DROP POLICY IF EXISTS leave_profile_read ON public.leave_profile;",
        "DROP POLICY IF EXISTS leave_profile_admin_write ON public.leave_profile;",
        "DROP POLICY IF EXISTS leave_department_read ON public.leave_department;",
        "DROP POLICY IF EXISTS leave_department_admin_write ON public.leave_department;",
        "DROP POLICY IF EXISTS leave_type_read ON public.leave_leavetype;",
        "DROP POLICY IF EXISTS leave_type_admin_write ON public.leave_leavetype;",
        "DROP POLICY IF EXISTS leave_balance_read ON public.leave_leavebalance;",
        "DROP POLICY IF EXISTS leave_balance_admin_write ON public.leave_leavebalance;",
        "DROP POLICY IF EXISTS leave_request_read ON public.leave_leaverequest;",
        "DROP POLICY IF EXISTS leave_request_insert ON public.leave_leaverequest;",
        "DROP POLICY IF EXISTS leave_request_review ON public.leave_leaverequest;",
        "DROP POLICY IF EXISTS leave_holiday_read ON public.leave_holiday;",
        "DROP POLICY IF EXISTS leave_holiday_admin_write ON public.leave_holiday;",
        "DROP POLICY IF EXISTS leave_notification_read ON public.leave_notification;",
        "DROP POLICY IF EXISTS leave_notification_insert ON public.leave_notification;",
        "DROP POLICY IF EXISTS leave_notification_update ON public.leave_notification;",
        "DROP POLICY IF EXISTS leave_audit_read ON public.leave_auditlog;",
        "DROP POLICY IF EXISTS leave_audit_insert ON public.leave_auditlog;",
        "ALTER TABLE public.auth_user DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_profile DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_department DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_leavetype DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_leavebalance DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_leaverequest DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_holiday DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_notification DISABLE ROW LEVEL SECURITY;",
        "ALTER TABLE public.leave_auditlog DISABLE ROW LEVEL SECURITY;",
        """
        REVOKE ALL ON TABLE
            public.auth_user,
            public.leave_profile,
            public.leave_department,
            public.leave_leavetype,
            public.leave_leavebalance,
            public.leave_leaverequest,
            public.leave_holiday,
            public.leave_notification,
            public.leave_auditlog,
            public.auth_group,
            public.auth_group_permissions,
            public.auth_permission,
            public.auth_user_groups,
            public.auth_user_user_permissions,
            public.django_admin_log,
            public.django_content_type,
            public.django_migrations,
            public.django_session
        FROM PUBLIC, anon, authenticated;
        """,
        """
        REVOKE ALL ON SEQUENCE
            public.leave_profile_id_seq,
            public.leave_department_id_seq,
            public.leave_leavetype_id_seq,
            public.leave_leavebalance_id_seq,
            public.leave_leaverequest_id_seq,
            public.leave_holiday_id_seq,
            public.leave_notification_id_seq,
            public.leave_auditlog_id_seq
        FROM PUBLIC, anon, authenticated;
        """,
        """
        REVOKE ALL ON SEQUENCE
            public.auth_group_id_seq,
            public.auth_permission_id_seq,
            public.auth_user_id_seq,
            public.django_admin_log_id_seq,
            public.django_content_type_id_seq
        FROM PUBLIC, anon, authenticated;
        """,
        "DROP FUNCTION IF EXISTS public.leave_can_manage_user(bigint);",
        "DROP FUNCTION IF EXISTS public.leave_review_request(bigint, text, text);",
        "DROP FUNCTION IF EXISTS public.leave_submit_request(bigint, date, date, text);",
        "DROP FUNCTION IF EXISTS public.leave_current_role();",
        "DROP FUNCTION IF EXISTS public.leave_current_user_id();",
    )
    with schema_editor.connection.cursor() as cursor:
        for statement in statements:
            cursor.execute(statement)


class Migration(migrations.Migration):
    dependencies = [
        ("leave", "0002_auditlog_department_holiday_notification_and_more"),
        ("sessions", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(enable_rls, disable_rls),
    ]
