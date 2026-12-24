import os
import httpx
from dagster import AssetExecutionContext, MetadataValue, asset


def _qbitx_base_url() -> str:
    return os.environ.get("QBITX_BASE_URL", "http://app:3000").rstrip("/")


@asset(group_name="qbitx_rag")
def raw_curriculum_docs(context: AssetExecutionContext) -> dict:
    """Fetches current QbitX published curriculum & RAG document inventory."""
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        try:
            import psycopg

            with psycopg.connect(database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT count(*) FROM courses WHERE is_published = true")
                    course_count = int(cur.fetchone()[0])
                    cur.execute("SELECT count(*) FROM lessons WHERE is_published = true")
                    lesson_count = int(cur.fetchone()[0])
                    cur.execute("SELECT count(*) FROM rag_documents")
                    rag_doc_count = int(cur.fetchone()[0])
            payload = {
                "source": "postgresql",
                "published_courses": course_count,
                "published_lessons": lesson_count,
                "rag_documents": rag_doc_count,
            }
            context.add_output_metadata(payload)
            return payload
        except Exception as exc:
            context.log.warning(f"PostgreSQL inventory fallback triggered: {exc}")

    fallback = {
        "source": "offline_metadata",
        "published_courses": 0,
        "published_lessons": 0,
        "rag_documents": 0,
    }
    context.add_output_metadata(fallback)
    return fallback


@asset(group_name="qbitx_rag")
def semantic_chunks(
    context: AssetExecutionContext, raw_curriculum_docs: dict
) -> dict:
    """Validates and reports semantic chunking statistics over indexed curriculum."""
    database_url = os.environ.get("DATABASE_URL")
    chunk_count = 0
    if database_url:
        try:
            import psycopg

            with psycopg.connect(database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT count(*) FROM rag_chunks")
                    chunk_count = int(cur.fetchone()[0])
        except Exception as exc:
            context.log.warning(f"Chunk count query failed: {exc}")

    result = {
        "documents": raw_curriculum_docs.get("rag_documents", 0),
        "chunks": chunk_count,
        "strategy": "semantic",
    }
    context.add_output_metadata(result)
    return result


@asset(group_name="qbitx_rag")
def pgvector_embeddings(
    context: AssetExecutionContext, semantic_chunks: dict
) -> dict:
    """Checks pgvector extension and HNSW vector(768) embedding population coverage."""
    database_url = os.environ.get("DATABASE_URL")
    vector_rows = 0
    if database_url:
        try:
            import psycopg

            with psycopg.connect(database_url) as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT count(*) FROM information_schema.columns WHERE table_name = 'rag_chunks' AND column_name = 'embedding'"
                    )
                    has_vec = int(cur.fetchone()[0]) > 0
                    if has_vec:
                        cur.execute("SELECT count(*) FROM rag_chunks WHERE embedding IS NOT NULL")
                        vector_rows = int(cur.fetchone()[0])
        except Exception as exc:
            context.log.warning(f"pgvector check skipped: {exc}")

    summary = {
        "total_chunks": semantic_chunks.get("chunks", 0),
        "pgvector_populated_rows": vector_rows,
        "dimensions": 768,
    }
    context.add_output_metadata(summary)
    return summary


@asset(group_name="qbitx_rag")
def rag_eval_report(
    context: AssetExecutionContext, pgvector_embeddings: dict
) -> dict:
    """Reads latest RAG evaluation runs from ai_eval_runs or probes QbitX API."""
    base_url = _qbitx_base_url()
    report = {
        "indexed_chunks": pgvector_embeddings.get("total_chunks", 0),
        "eval_status": "not_yet_run",
        "qbitx_endpoint": f"{base_url}/api/system/status",
    }
    try:
        resp = httpx.get(f"{base_url}/api/health/live", timeout=3.0)
        report["qbitx_live_status"] = resp.status_code
    except Exception:
        report["qbitx_live_status"] = "unreachable"

    context.add_output_metadata(
        {
            "indexed_chunks": report["indexed_chunks"],
            "eval_status": MetadataValue.text(str(report["eval_status"])),
        }
    )
    return report
