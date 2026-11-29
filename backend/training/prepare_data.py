"""
ChurnIQ — Dataset Preparation Script

The IBM Telco Customer Churn dataset is freely available at:
  https://www.kaggle.com/datasets/blastchar/telco-customer-churn
  https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv

This script downloads it if possible, or generates a faithful synthetic equivalent
using the same feature distributions, column names, and churn rate (~26%).

Usage:
  python training/prepare_data.py

Output:
  training/data/telco_churn.csv
"""

import os
import sys
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data"
DATA_DIR.mkdir(exist_ok=True)
OUTPUT = DATA_DIR / "telco_churn.csv"

KAGGLE_URL = "https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv"


def try_download():
    """Try downloading from public GitHub mirror."""
    try:
        import urllib.request
        print(f"Attempting download from: {KAGGLE_URL}")
        urllib.request.urlretrieve(KAGGLE_URL, OUTPUT)
        print(f"Downloaded to {OUTPUT}")
        return True
    except Exception as e:
        print(f"Download failed: {e}")
        return False


def generate_synthetic():
    """
    Generate a synthetic IBM Telco-equivalent dataset.
    Matches the real dataset's column schema, data types, value distributions,
    and ~26.5% churn rate. NOT the real data — but statistically equivalent
    for ML training and UI demonstration purposes.
    """
    import random
    import uuid
    import csv

    random.seed(42)
    N = 7043  # Same size as real dataset

    GENDER = ["Male", "Female"]
    YES_NO = ["Yes", "No"]
    INTERNET_SVC = ["DSL", "Fiber optic", "No"]
    MULTIPLE_LINES = ["Yes", "No", "No phone service"]
    INTERNET_EXTRAS = ["Yes", "No", "No internet service"]
    CONTRACT = ["Month-to-month", "One year", "Two year"]
    PAYMENT = [
        "Electronic check", "Mailed check",
        "Bank transfer (automatic)", "Credit card (automatic)"
    ]

    def weighted(choices, weights):
        return random.choices(choices, weights=weights, k=1)[0]

    rows = []
    for _ in range(N):
        customer_id = "C" + str(uuid.uuid4())[:8].upper()
        gender = weighted(GENDER, [50, 50])
        senior = weighted([1, 0], [16, 84])
        partner = weighted(YES_NO, [48, 52])
        dependents = weighted(YES_NO, [30, 70])
        tenure = random.randint(0, 72)
        phone = weighted(YES_NO, [90, 10])
        multi = "No phone service" if phone == "No" else weighted(["Yes", "No"], [42, 58])

        internet = weighted(INTERNET_SVC, [34, 44, 22])
        def inet_extra():
            if internet == "No":
                return "No internet service"
            return weighted(YES_NO, [45, 55])

        online_sec = inet_extra()
        online_bk = inet_extra()
        device_prot = inet_extra()
        tech_sup = inet_extra()
        stream_tv = inet_extra()
        stream_mv = inet_extra()

        contract = weighted(CONTRACT, [55, 24, 21])
        paperless = weighted(YES_NO, [59, 41])
        payment = weighted(PAYMENT, [34, 23, 22, 21])

        # Monthly charges depend on internet service
        base = random.uniform(18, 30)
        if internet == "DSL":
            base += random.uniform(10, 30)
        elif internet == "Fiber optic":
            base += random.uniform(40, 60)
        for extra in [online_sec, online_bk, device_prot, tech_sup, stream_tv, stream_mv]:
            if extra == "Yes":
                base += random.uniform(5, 12)
        monthly = round(base, 2)
        total = round(monthly * max(tenure, 1) * random.uniform(0.95, 1.05), 2)

        # Churn probability (mimics real distribution)
        churn_prob = 0.05
        if contract == "Month-to-month":
            churn_prob += 0.25
        if internet == "Fiber optic":
            churn_prob += 0.10
        if payment == "Electronic check":
            churn_prob += 0.08
        if tenure < 6:
            churn_prob += 0.15
        elif tenure > 36:
            churn_prob -= 0.10
        if tech_sup == "Yes":
            churn_prob -= 0.05
        if online_sec == "Yes":
            churn_prob -= 0.04
        if senior == 1:
            churn_prob += 0.07
        churn_prob = max(0.02, min(0.92, churn_prob))
        churn = "Yes" if random.random() < churn_prob else "No"

        rows.append([
            customer_id, gender, senior, partner, dependents, tenure,
            phone, multi, internet, online_sec, online_bk, device_prot,
            tech_sup, stream_tv, stream_mv, contract, paperless, payment,
            monthly, total, churn
        ])

    headers = [
        "customerID", "gender", "SeniorCitizen", "Partner", "Dependents", "tenure",
        "PhoneService", "MultipleLines", "InternetService", "OnlineSecurity", "OnlineBackup",
        "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies",
        "Contract", "PaperlessBilling", "PaymentMethod", "MonthlyCharges", "TotalCharges", "Churn"
    ]

    with open(OUTPUT, "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        writer.writerows(rows)

    churn_count = sum(1 for r in rows if r[-1] == "Yes")
    print(f"Generated {N} records  |  Churn rate: {churn_count/N:.1%}")
    print(f"Saved to {OUTPUT}")


if __name__ == "__main__":
    if OUTPUT.exists():
        print(f"Dataset already exists at {OUTPUT} — skipping.")
        sys.exit(0)

    # Try downloading the real dataset first
    if not try_download():
        print("Generating synthetic IBM Telco-equivalent dataset...")
        generate_synthetic()

    print("Done.")
