"""Extremes of hourly point and area-mean temperatures in fixed UTC+1."""
import calendar
import numpy as np

def monthly_records(year, hourly, previous, ys, xs, weights):
    # Include the preceding evening when finding the first night's minimum.
    a = np.concatenate((previous, hourly), axis=2)
    if a.shape[2] % 24 != 3 or not np.isfinite(a).all():
        raise ValueError(f'Niepełne godziny temperatury w roku {year}')
    h = np.vstack((a[ys, xs], weights @ a.reshape(-1, a.shape[2])))
    days = h[:, 3:].reshape(len(h), -1, 24)
    nights = h[:, :-3].reshape(len(h), -1, 24)[:, :, :9]
    high, low, night = days.max(2), days.min(2), nights.min(2)
    if low.min() < -70 or high.max() > 60:
        raise ValueError(f'Temperatura poza zakresem w roku {year}')
    # Preserve unrounded hourly values for day thresholds. Dates are 1-based.
    def aggregate(start, stop):
        top, bottom, warm = [v[:, start:stop] for v in (high, low, night)]
        return np.column_stack((
            np.rint(top.max(1)*10), top.argmax(1)+1,
            np.rint(bottom.min(1)*10), bottom.argmin(1)+1,
            np.rint(warm.max(1)*10), warm.argmax(1)+1,
            (top>=30).sum(1), (top<0).sum(1), (top<=-10).sum(1)
        )).astype(int)

    months = []
    start = 0
    for m in range(1,13):
        stop = min(start+calendar.monthrange(year,m)[1], high.shape[1])
        if stop<=start:break
        months.append(aggregate(start,stop))
        if m==12:
            # The current series is complete through at least Dec 23.
            # Store matching historical prefixes for the incomplete December.
            for n in range(23,stop-start):
                months.append(aggregate(start,start+n))
        start=stop
    return np.stack(months,axis=1)
