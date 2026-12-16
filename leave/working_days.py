from datetime import date, timedelta

from .models import Holiday


def count_working_days(start: date, end: date) -> int:
    if end < start:
        return 0

    holidays = set(
        Holiday.objects.filter(date__range=(start, end)).values_list("date", flat=True)
    )
    day_count = 0
    current = start
    while current <= end:
        if current.weekday() < 5 and current not in holidays:
            day_count += 1
        current += timedelta(days=1)
    return day_count
