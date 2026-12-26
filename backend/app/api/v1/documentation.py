"""Documentation generator API endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user_id
from app.database.session import get_db
from app.models.security_docs import GeneratedDocument
from app.schemas.security_docs import (
    GenerateDocumentationRequest,
    GeneratedDocumentOut,
)
from app.services.documentation_service import generate_repository_documentation
from app.services.repository_service import get_accessible_repository

router = APIRouter(tags=["Documentation"])


@router.post(
    "/repositories/{repo_id}/documentation/generate",
    response_model=GeneratedDocumentOut,
)
async def create_documentation(
    repo_id: int,
    payload: GenerateDocumentationRequest,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> GeneratedDocumentOut:
    """Generate Markdown documentation from indexed repository intelligence."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    doc = await generate_repository_documentation(
        db=db, repo=repo, doc_type=payload.doc_type, settings=settings
    )
    return GeneratedDocumentOut.model_validate(doc, from_attributes=True)


@router.get(
    "/repositories/{repo_id}/documentation",
    response_model=List[GeneratedDocumentOut],
)
async def list_documentation(
    repo_id: int,
    user_id: Optional[int] = Depends(get_optional_user_id),
    db: AsyncSession = Depends(get_db),
) -> List[GeneratedDocumentOut]:
    """List previously generated documentation artifacts."""
    repo = await get_accessible_repository(db, repo_id, user_id)
    rows = (
        await db.execute(
            select(GeneratedDocument)
            .where(GeneratedDocument.repository_id == repo.id)
            .order_by(GeneratedDocument.created_at.desc())
        )
    ).scalars().all()
    return [GeneratedDocumentOut.model_validate(d, from_attributes=True) for d in rows]
