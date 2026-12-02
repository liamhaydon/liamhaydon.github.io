-- Idle time = minutes plugged in but not charging. Which kinds of locations have the most?
SELECT
    location_type,
    COUNT(*)                                                         AS sessions,
    ROUND(AVG(plugged_min - charging_min), 1)                        AS avg_idle_min,
    ROUND(100.0 * SUM(plugged_min - charging_min) / SUM(plugged_min)) AS idle_pct_of_plugged_time
FROM ev_sessions
WHERE status = 'Completed'
GROUP BY location_type
ORDER BY idle_pct_of_plugged_time DESC;
