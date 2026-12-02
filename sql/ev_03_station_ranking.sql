-- Rank every charger by number of completed sessions and show its share of the total.
SELECT
    RANK() OVER (ORDER BY COUNT(*) DESC)                       AS rank,
    station,
    location_type,
    COUNT(*)                                                   AS sessions,
    ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1)         AS pct_of_sessions
FROM ev_sessions
WHERE status = 'Completed'
GROUP BY station, location_type
ORDER BY rank;
