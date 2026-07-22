-- Reorder the fixed exam in place. Question IDs and all answer relations remain unchanged.
UPDATE "Question"
SET "order" = CASE "id"
  WHEN 'basic-03' THEN 1
  WHEN 'basic-04' THEN 2
  WHEN 'basic-05' THEN 3
  WHEN 'basic-06' THEN 4
  WHEN 'basic-07' THEN 5
  WHEN 'basic-10' THEN 6
  WHEN 'basic-12' THEN 7
  WHEN 'safety-01' THEN 8
  WHEN 'safety-03' THEN 9
  WHEN 'safety-04' THEN 10
  WHEN 'basic-01' THEN 11
  WHEN 'basic-09' THEN 12
  WHEN 'basic-11' THEN 13
  WHEN 'safety-02' THEN 14
  WHEN 'basic-02' THEN 15
  WHEN 'basic-08' THEN 16
  WHEN 'safety-05' THEN 17
  WHEN 'office-01' THEN 18
  WHEN 'verify-01' THEN 19
  WHEN 'safety-06' THEN 20
  WHEN 'coding-01' THEN 21
  ELSE "order"
END
WHERE "id" IN (
  'basic-03', 'basic-04', 'basic-05', 'basic-06', 'basic-07', 'basic-10', 'basic-12',
  'safety-01', 'safety-03', 'safety-04', 'basic-01', 'basic-09', 'basic-11', 'safety-02',
  'basic-02', 'basic-08', 'safety-05', 'office-01', 'verify-01', 'safety-06', 'coding-01'
);
