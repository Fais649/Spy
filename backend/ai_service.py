import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from typing import List, Dict, Optional

class AIService:
    def __init__(self, model_path: str = "./models/smollm2"):
        print(f"Loading model from {model_path}...")
        self.tokenizer = AutoTokenizer.from_pretrained(model_path)
        self.model = AutoModelForCausalLM.from_pretrained(
            model_path,
            device_map="auto",
            dtype=torch.bfloat16
        )

    def generate_answer(
        self,
        question: str,
        current_answers: Optional[List[str]] = None,
        similar_examples: Optional[List[str]] = None
    ) -> str:
        # Build system prompt
        system_parts = [
            "You are a witty assistant with casual English. Answer in 5 to 10 words exactly.",
        ]

        # Inject current-round answers so AI can mimic their style
        if current_answers:
            system_parts.append("Other players gave answers like:")
            for a in current_answers:
                system_parts.append(f"- \"{a}\"")

        # Inject similar past answers as style reference (just the answers, no Q)
        if similar_examples:
            system_parts.append("Here are some past answers in similar situations:")
            for ex in similar_examples:
                # strip any Q: prefix that might be in the stored text
                clean = ex.split("A:")[-1].strip().strip("\"'")
                system_parts.append(f"- \"{clean}\"")

        system_parts.append("Give your own short direct answer now. No prefixes, no labels.")

        system_prompt = "\n".join(system_parts)

        for attempt in range(3):
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": question}
            ]

            inputs = self.tokenizer.apply_chat_template(
                messages,
                tokenize=True,
                add_generation_prompt=True,
                return_tensors="pt",
                return_dict=True
            ).to(self.model.device)

            outputs = self.model.generate(
                **inputs,
                max_new_tokens=20,
                temperature=0.7 + attempt * 0.1,
                do_sample=True
            )

            input_length = inputs["input_ids"].shape[1]
            response = self.tokenizer.decode(outputs[0][input_length:], skip_special_tokens=True)
            response = response.strip()

            word_count = len(response.split())
            if 5 <= word_count <= 10:
                return response

        words = response.split()
        if len(words) < 5:
            words = words + ["um"] * (5 - len(words))
        elif len(words) > 10:
            words = words[:10]
        return " ".join(words)
