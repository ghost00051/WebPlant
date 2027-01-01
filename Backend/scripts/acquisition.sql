-- Уникальные браузеры с согласием на аналитику за 28 дней.
-- Первый вход через главную, статью или карточку. Шаги после него независимы:
-- уже зарегистрированные посетители могут пропустить форму регистрации.
WITH events AS (
    SELECT id, visitor_id, event, properties, path, created_at
    FROM product_events
    WHERE created_at >= current_date - 27 AND visitor_id IS NOT NULL
), entry AS (
    SELECT DISTINCT ON (visitor_id) visitor_id, id, created_at,
        CASE WHEN path = '/en' OR path LIKE '/en/%' THEN 'en' ELSE 'ru' END AS lang,
        event AS entry_type, path AS entry_path
    FROM events
    WHERE event IN ('landing_view', 'guide_view')
    ORDER BY visitor_id, created_at, id
), steps AS (
    SELECT a.visitor_id, a.lang, a.entry_type, a.entry_path,
        coalesce(v.utm_source, v.referrer_host, 'unknown') AS source,
        bool_or(e.event = 'plant_selected') AS selected,
        bool_or(e.event = 'register_view') AS opened,
        bool_or(e.event = 'register') AS signed_up,
        bool_or(e.event = 'plant_created') AS added,
        bool_or(e.event = 'push_subscribed') AS push_enabled,
        bool_or(e.event = 'watering_marked') AS watered
    FROM entry a JOIN events e ON e.visitor_id = a.visitor_id
        AND (e.created_at, e.id) >= (a.created_at, a.id)
    LEFT JOIN LATERAL (
        SELECT utm_source, referrer_host FROM site_visit_days
        WHERE visitor_id = a.visitor_id AND day >= current_date - 27
        ORDER BY day LIMIT 1
    ) v ON true
    GROUP BY a.visitor_id, a.lang, a.entry_type, a.entry_path, source
)
SELECT lang, entry_type, entry_path, source, count(*) AS visitors,
    count(*) FILTER (WHERE selected) AS selected,
    count(*) FILTER (WHERE opened) AS opened,
    count(*) FILTER (WHERE signed_up) AS signed_up,
    count(*) FILTER (WHERE added) AS added,
    count(*) FILTER (WHERE push_enabled) AS push_enabled,
    count(*) FILTER (WHERE watered) AS watered
FROM steps GROUP BY lang, entry_type, entry_path, source ORDER BY visitors DESC;
