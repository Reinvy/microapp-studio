-- Create the development and test databases on first container initialization.
SELECT 'CREATE DATABASE microapp_studio'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'microapp_studio')
\gexec

SELECT 'CREATE DATABASE microapp_studio_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'microapp_studio_test')
\gexec
