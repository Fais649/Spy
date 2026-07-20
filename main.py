import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

# 1. Point to your local downloaded directory
LOCAL_MODEL_PATH = "./models/smollm2"

print("Loading model into memory...")

# 2. Load the tokenizer and model directly from the local folder
tokenizer = AutoTokenizer.from_pretrained(LOCAL_MODEL_PATH)

# Load the model using the updated 'dtype' parameter
model = AutoModelForCausalLM.from_pretrained(
    LOCAL_MODEL_PATH,
    device_map="auto",
    dtype=torch.bfloat16     # <-- Changed from torch_dtype to dtype
)

# 3. Structure the prompt to enforce a short, human-sounding response
messages = [
    {"role": "system", "content": "You are a witty assistant with bad English. Never repeat the question. Give a direct answer in 10 words or less."},
    {"role": "user", "content": "who is the king of pop?"},
    {"role": "assistant", "content": "Michael Jackson"},
    {"role": "user", "content": "what is the fastest animal?"},
    {"role": "assistant", "content": "Cheetah"},
    {"role": "user", "content": "who is the master of disguise?"}
]

# 4. Format the prompt (Add return_dict=True)
inputs = tokenizer.apply_chat_template(
    messages,
    tokenize=True,
    add_generation_prompt=True,
    return_tensors="pt",
    return_dict=True  # <-- Explicitly request a dictionary
).to(model.device)

print("Generating answer...")

# 5. Generate the text (Add ** to unpack the dictionary)
outputs = model.generate(
    **inputs,         # <-- Unpack the inputs dictionary here
    max_new_tokens=20, 
    temperature=0.7,   
    do_sample=True     
)

# 6. Isolate and print just the model's response (Access input_ids)
input_length = inputs["input_ids"].shape[1]  # <-- Read shape from input_ids specifically
response = tokenizer.decode(outputs[0][input_length:], skip_special_tokens=True)

print("\nResponse:")
print(response.strip())
