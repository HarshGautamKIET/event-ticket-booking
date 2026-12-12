from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text


def test_migrations_upgrade_match_models_and_downgrade(engine):
    schema = f"migration_{uuid4().hex}"
    with engine.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    url = engine.url.update_query_dict({"options": f"-csearch_path={schema}"})
    config = Config("alembic.ini")
    config.attributes["database_url"] = url
    migrated = create_engine(url)
    try:
        command.upgrade(config, "head")
        assert set(inspect(migrated).get_table_names()) == {
            "users",
            "events",
            "bookings",
            "alembic_version",
        }
        command.check(config)
        command.downgrade(config, "base")
        assert inspect(migrated).get_table_names() == ["alembic_version"]
        command.upgrade(config, "head")
    finally:
        migrated.dispose()
        with engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
