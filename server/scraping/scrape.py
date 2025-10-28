import requests
import pandas as pd
import google.generativeai as genai
import os 
from dotenv import load_dotenv
import psycopg2
import time
load_dotenv()
api_key = os.getenv("GEMINI_API_KEY")
genai.configure(api_key=api_key)
model = genai.GenerativeModel("gemini-2.5-flash-lite")

conn = psycopg2.connect(
    host= "localhost",
    database= "codestream",
    user= "mukuldixit",
    password= os.getenv("DB_PASSWORD"),
    port= 5432,
)
cur = conn.cursor()
print('database connected')


# {# load_dotenv()
# api_key = os.getenv("GEMINI_API_KEY")
# if not api_key:
#     print("Warning: GEMINI_API_KEY not found. Using default API URL.")
#     API_KEY = ""
# else:
#     API_KEY = api_key
 
# genai.configure(api_key=api_key)
# title="Brace Expansion II"
# id= 1096
# prompt = """Write a concise technical explanation for the problem "Brace Expansion II" from leetcode (ID: 1096) if it could raise reason 2 to finish just explain what is asked in the question rather than using the exact words. Follow this structure exactly and do not use any star symbols (*) anywhere in the response.

# -Problem Statement
# - One short paragraph that states what the input is and what must be returned.

# -Examples
# - Provide 1 or 2 examples. Each example must show:
#   Input: <formatted input>
#   Output: <formatted output>
#   Explanation: one short sentence.

# -Intuition
# - One short paragraph that explains the core idea behind the solution. Use minimal words but clarify why the approach works.

# -Constructive Step-by-Step Solution
# - Provide a numbered list of steps (1., 2., 3., ...)
# - Include pseudocode or a short code sketch if it helps.
# - At the end of this section include two lines:
#   Time Complexity: <complexity>
#   Space Complexity: <complexity>

# -Constraints
# - List the constraints exactly as they apply (one per line).

# Formatting rules:
# - Do not use any star characters or bullet asterisks.
# - Keep language direct, avoid storytelling and flourish.
# - Prefer short sentences, clear variable names, and simple examples.
# - Output plain text only (no JSON, no extra commentary)."""

# model = genai.GenerativeModel("gemini-2.5-flash")
# response = model.generate_content(
#         prompt,
#         generation_config={
#             "temperature": 0.7,
#             "max_output_tokens": 8192,
#         },
#     )

# print(response.candidates[0].content.parts[0].text)

# ___________________________________}

owner = "krishnadey30"

repo = "LeetCode-Questions-CompanyWise"
repo_api = f"https://api.github.com/repos/{owner}/{repo}/contents/"
problem_link = "Leetcode Question Link"
files = requests.get(repo_api).json()

if isinstance(files, dict):
    print(files)
    raise SystemExit("Error: GitHub API returned message instead of file list.")
count = 0
for file in files:
    if count < 40:
        count += 1
        continue

    if not file["name"].endswith(".csv"):
        continue

    company = file["name"].replace(".csv", "")
    print(f"Processing company file: {company}")

    idx = company.find("_")
    company_name = company[:idx] if idx != -1 else company
    file_url = file["download_url"]

    df = pd.read_csv(file_url)
    print(f"{company_name} → {len(df)} questions")

    for i in range(min(len(df), 30)):
        problem_id = df.iloc[i, 0]
        problem_title = df.iloc[i, 1]
        problem_link = df.iloc[i, 5]
        concept = ""

        print(f"{i+1}. {problem_title} - {problem_link} - {problem_id}")

        cur.execute("SELECT topic FROM problems WHERE title = %s", (problem_title,))
        row = cur.fetchone()

        if row:
            existing_topic = row[0]

            # If topic = "Error", try regenerating concept
            if existing_topic.lower() == "error":
                prompt = (
                    f"Identify the primary DSA concept for the LeetCode problem titled "
                    f"'{problem_title}' (ID: {problem_id}). "
                    f"Output only one short keyword or phrase (max 3 words)."
                )
                try:
                    response = model.generate_content(prompt)
                    if response.candidates and response.candidates[0].content.parts:
                        concept = response.candidates[0].content.parts[0].text.strip()
                    else:
                        concept = "Error"
                except Exception as e:
                    print("Gemini error:", e)
                    concept = "Error"

                cur.execute("UPDATE problems SET topic = %s WHERE title = %s", (concept, problem_title))
                print(f"Updated topic for existing question → {concept}")
            else:
                print("Existing topic found, no update needed.")
            # Add company if not already present
            cur.execute("""
                UPDATE problems
                SET companies = array_append(companies, %s)
                WHERE title = %s
                AND NOT (%s = ANY(companies))
            """, (company_name, problem_title, company_name))

        else:
            # Problem not in DB → Generate topic
            prompt = (
                f"Identify the primary DSA concept for the LeetCode problem titled "
                f"'{problem_title}' (ID: {problem_id}). "
                f"Output only one short keyword or phrase (max 3 words)."
            )
            try:
                response = model.generate_content(prompt)
                if response.candidates and response.candidates[0].content.parts:
                    concept = response.candidates[0].content.parts[0].text.strip()
                else:
                    concept = "Error"
                    time.sleep(30)
            except Exception as e:
                print("Gemini error:", e)
                concept = "Error"
                time.sleep(60)

            cur.execute("""
                INSERT INTO problems (title, url, companies, topic)
                VALUES (%s, %s, %s, %s)
            """, (problem_title, problem_link, [company_name], concept))
            print(f"Added new question → {problem_title} | {concept}")

        conn.commit()
        print("Data committed.\n")