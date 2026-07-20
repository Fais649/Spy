
# SPEC — AI service

## File

`backend/ai_service.py` — 78 lines

## Model

- **Architecture**: HuggingFace `SmolLM2-135M` (LlamaForCausalLM)
- **Params**: 135M — 32 hidden layers, hidden size 960, 15 attention heads, 5 KV heads, 8192 max tokens
- **Location**: `./models/smollm2/`
- **Loading**: `AutoModelForCausalLM.from_pretrained(path, device_map="auto", dtype=torch.bfloat16)`
- **Files needed**: `config.json`, `tokenizer.json`, `model.safetensors`, `tokenizer_config.json`, `vocab.json`, `merges.txt`

## initialize

`backend/ai_service.py:6` — `AIService.__init__(model_path)`

- Loads tokenizer and model at construction time
- Called on FastAPI startup (`main.py:53`)
- If model loading fails, `ai_service` global stays `None`; game uses fallback string `"nothanks"` instead

## generate: `generate_answer(question, current_answers, similar_examples)`

### Prompt Construction (`ai_service.py:21-42`)

```
You are a witty assistant with casual English. Answer in 5 to 10 words exactly.
Other players gave answers like:
- "<answer1>"
- "<answer2>"
Here are some past answers in similar situations:
- "<similar_answer1>"
- "<similar_answer2>"
Give your own short direct answer now. No prefixes, no labels.
```

- `current_answers`: human answers already submitted this round (for live style mimicry)
- `similar_examples`: raw documents from ChromaDB in format `"Q: ... A: ..."` — strips to just the answer part

### Retry Loop (`ai_service.py:44-71`)

3 attempts:
- `temperature`: 0.7, 0.8, 0.9 (increasing randomness per retry)
- `max_new_tokens`: 20
- `do_sample`: True
- If response is 5–10 words → return immediately
- If all 3 attempts fail → truncate or pad last response

### Fallback Padding (`ai_service.py:73-78`)
- If <5 words → append "um" until length 5
- If >10 words → truncate to first 10 words

### RAG Setup

See `backend/vector_store.py` and `SPEC-backend.md`.

Chromadb:
- `VectorStore` class wraps `chromadb.PersistentClient(path="./vector_db")`
- Collection: `"qa_pairs"` — stores `"Q: <question> A: <answer>"` strings
- `store_answers(question, answers)`: called after each resolved round — stores human answers only (excludes `__ai__`)
- `query_similar(question, n=3)`: called during `ask_question` — returns up to 3 similar past Q&A strings
- Graceful if chromadb import fails (`HAS_CHROMA = False`) — RAG disabled silently
- ChromaDB uses default embedding model (`all-MiniLM-L6-v2` via sentence-transformers)

## Prompt Design Notes

- AI mimics current-round human answers to avoid being too obviously different
- AI mimics past human answers (from RAG) to maintain consistent style across the game
- System prompt explicitly says "No prefixes, no labels" to prevent the model from adding "Answer:" or "AI:" prefixes
- 5–10 word constraint is enforced both by prompt instruction AND post-generation validation
