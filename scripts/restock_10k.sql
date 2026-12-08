-- Restock 10,000 book copies across the existing branches and products.
-- Adds only product_instance rows; each run adds another 10,000.
-- Needs migrations/001_auto_increment.sql.
-- Run:  mariadb -u root -p bookstore < scripts/restock_10k.sql

INSERT INTO product_instance (stock_date, branch_id, product_serial)
WITH digit AS (
    SELECT 0 AS d UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
    UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9
),
n AS (   -- 0 to 9999
    SELECT a.d + 10 * b.d + 100 * c.d + 1000 * e.d AS i
    FROM digit a, digit b, digit c, digit e
),
combo AS (   -- every branch and product pair, numbered from 0
    SELECT b.branch_id, p.product_serial,
           ROW_NUMBER() OVER (ORDER BY b.branch_id, p.product_serial) - 1 AS k,
           COUNT(*) OVER () AS total
    FROM branch b
    CROSS JOIN product p
)
SELECT DATE_SUB(CURDATE(), INTERVAL FLOOR(RAND() * 180) DAY),   -- within the last 180 days
       combo.branch_id, combo.product_serial
FROM n
JOIN combo ON combo.k = n.i % combo.total;

SELECT ROW_COUNT() AS copies_added;
