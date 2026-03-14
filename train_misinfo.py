# train_misinfo.py
from datasets import load_dataset, Dataset
from transformers import AutoTokenizer, AutoModelForSequenceClassification, TrainingArguments, Trainer
import numpy as np
from sklearn.model_selection import train_test_split

# 1) load / prepare your dataset: example uses a CSV with 'text' + 'label'
# label: 1 = verified/true, 0 = unverified/false
import pandas as pd
df = pd.read_csv('my_combined_misinfo.csv')  # you prepare this from LIAR/FakeNewsNet/FEVER
train_df, val_df = train_test_split(df, test_size=0.1, random_state=42, stratify=df['label'])
train = Dataset.from_pandas(train_df)
val = Dataset.from_pandas(val_df)

MODEL = "distilbert-base-uncased"
tokenizer = AutoTokenizer.from_pretrained(MODEL)

def preprocess(batch):
    return tokenizer(batch['text'], truncation=True, padding='max_length', max_length=256)

train = train.map(preprocess, batched=True)
val = val.map(preprocess, batched=True)
train.set_format(type='torch', columns=['input_ids','attention_mask','label'])
val.set_format(type='torch', columns=['input_ids','attention_mask','label'])

model = AutoModelForSequenceClassification.from_pretrained(MODEL, num_labels=2)

args = TrainingArguments(
    output_dir='./out-misinfo',
    per_device_train_batch_size=8,
    per_device_eval_batch_size=16,
    num_train_epochs=3,
    evaluation_strategy='epoch',
    save_strategy='epoch',
    fp16=False
)

def compute_metrics(eval_pred):
    logits, labels = eval_pred
    preds = np.argmax(logits, axis=-1)
    acc = (preds == labels).mean()
    return {'accuracy': acc}

trainer = Trainer(model=model, args=args, train_dataset=train, eval_dataset=val, compute_metrics=compute_metrics)
trainer.train()
trainer.save_model('./out-misinfo/final')
tokenizer.save_pretrained('./out-misinfo/final')