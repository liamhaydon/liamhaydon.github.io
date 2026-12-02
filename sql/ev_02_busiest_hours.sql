-- What are the five busiest start times (weekday + hour)?
SELECT
    CASE strftime('%w', start)
        WHEN '0' THEN 'Sun' WHEN '1' THEN 'Mon' WHEN '2' THEN 'Tue' WHEN '3' THEN 'Wed'
        WHEN '4' THEN 'Thu' WHEN '5' THEN 'Fri' ELSE 'Sat'
    END                                   AS weekday,
    CAST(strftime('%H', start) AS INT)    AS hour,
    COUNT(*)                              AS sessions
FROM ev_sessions
WHERE status = 'Completed'
GROUP BY weekday, hour
ORDER BY sessions DESC
LIMIT 5;
