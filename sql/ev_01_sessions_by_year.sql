-- How many completed charging sessions happened each year, and how much energy did they deliver?
-- (2023 only goes through November.)
SELECT
    strftime('%Y', start)      AS year,
    COUNT(*)                   AS sessions,
    ROUND(SUM(energy_kwh))     AS kwh_delivered
FROM ev_sessions
WHERE status = 'Completed'
GROUP BY year
ORDER BY year;
