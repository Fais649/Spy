import random

class QuestionGenerator:
    def __init__(self):
        self.questions = [
            "who is the king of pop?",
            "what is the fastest animal?",
            "who is the master of disguise?",
            "what is the capital of France?",
            "who wrote Romeo and Juliet?",
            "what is the color of the sky?",
            "which planet is known as the red planet?",
            "what is the largest ocean on Earth?",
            "who painted the Mona Lisa?",
            "what is the boiling point of water?"
        ]

    def get_random_question(self) -> str:
        return random.choice(self.questions)
