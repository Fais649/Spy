import os
import uuid
import time
from typing import List, Dict

VECTOR_DB_PATH = "./vector_db"

try:
    import chromadb
    from chromadb.config import Settings
    HAS_CHROMA = True
except ImportError:
    HAS_CHROMA = False


class VectorStore:
    def __init__(self):
        self.collection = None
        if not HAS_CHROMA:
            print("chromadb not available — RAG disabled")
            return
        try:
            self.client = chromadb.PersistentClient(
                path=VECTOR_DB_PATH,
                settings=Settings(anonymized_telemetry=False)
            )
            self.collection = self.client.get_or_create_collection("qa_pairs")
        except Exception as e:
            print(f"chromadb init failed — RAG disabled: {e}")
            self.collection = None

    def store_answers(self, question: str, answers: List[Dict]):
        """Store a question and its human answers (exclude AI)."""
        if self.collection is None:
            return

        human_answers = [a for a in answers if a["player_id"] != "__ai__"]
        if not human_answers:
            return

        texts = [f"Q: {question} A: {a['text']}" for a in human_answers]
        ids = [str(uuid.uuid4()) for _ in human_answers]
        questions_list = [question for _ in human_answers]

        self.collection.add(
            documents=texts,
            ids=ids,
            metadatas=[{"question": q} for q in questions_list]
        )

    def query_similar(self, question: str, n: int = 3) -> List[str]:
        """Retrieve similar past Q&A pairs for few-shot prompting."""
        if self.collection is None:
            return []

        try:
            results = self.collection.query(
                query_texts=[question],
                n_results=min(n, self.collection.count())
            )
            if results and results["documents"] and results["documents"][0]:
                return results["documents"][0]
        except Exception:
            pass
        return []

    def count(self) -> int:
        if self.collection is None:
            return 0
        try:
            return self.collection.count()
        except Exception:
            return 0
