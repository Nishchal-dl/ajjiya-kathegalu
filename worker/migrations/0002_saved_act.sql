-- The act of the saved scene. If a new version of the episode no longer has the scene, nothing else
-- says which act to restart.
ALTER TABLE progress ADD COLUMN act TEXT;
