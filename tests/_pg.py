"""Ajuda para os testes: cria uma base de dados Postgres limpa por bateria de testes.

Usa TEST_DATABASE_URL (por omissão postgres://postgres:postgres@localhost:5432/postgres)
como ligação de administração e cria/recria a base indicada.
"""
import os
import psycopg

ADMIN_URL = os.environ.get("TEST_DATABASE_URL", "postgres://postgres:postgres@localhost:5432/postgres")


def fresh_db(name: str) -> str:
    """Apaga e recria a base `name`; devolve o URL de ligação."""
    with psycopg.connect(ADMIN_URL, autocommit=True) as c:
        c.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        c.execute(f'CREATE DATABASE "{name}"')
    base, _ = ADMIN_URL.rsplit("/", 1)
    return f"{base}/{name}"


def connect(url: str):
    return psycopg.connect(url, autocommit=True)
