# MODEL_CARD.md — ChurnIQ Random Forest Churn Predictor v1

## 1. Model Details
- **Model Name**: ChurnIQ Random Forest v1
- **Model Type**: Supervised Binary Classification (Churn vs. Retained)
- **Algorithm**: `RandomForestClassifier` (Pipeline with `StandardScaler` for numeric features and `OneHotEncoder` for categorical features)
- **Framework**: `scikit-learn` 1.9.1 / Python 3.11
- **Hyperparameters**:
  - `n_estimators`: 100
  - `max_depth`: 8
  - `min_samples_split`: 10
  - `min_samples_leaf`: 4
  - `class_weight`: `balanced`
  - `random_state`: 42
- **Model Artifact**: `backend/artifacts/churn_pipeline_v1.joblib`
- **Metadata**: `backend/artifacts/churn_metadata_v1.json`

---

## 2. Intended Use
- **Primary Use**: Identify telecommunications subscribers who are at risk of churning to enable proactive customer retention campaigns.
- **Inference Methods**:
  1. Single-customer interactive prediction via web dashboard.
  2. Batch bulk CSV upload and scoring.
- **Intended Users**: Customer success teams, retention specialists, and telecom operations analysts.
- **Out-of-Scope**: Automated account termination or unsupervised punitive actions.

---

## 3. Training Data & Preprocessing
- **Dataset**: IBM Telco Customer Churn (Kaggle/IBM demonstration dataset).
- **Total Records**: 7,043 customers (historical demonstration data).
- **Target Variable**: `Churn` (0 = Retained, 1 = Churned). Historical churn rate: **26.54%** (imbalanced).
- **Data Splitting**:
  - 80% Training (5,634 rows) / 20% Held-Out Testing (1,409 rows).
  - **Stratified split** applied to preserve class proportions and prevent data leakage.
- **Data Cleaning**:
  - `customerID` dropped (non-predictive identifier).
  - Blank spaces in `TotalCharges` coerced to numeric and imputed using `tenure * MonthlyCharges`.
  - Binary and categorical values normalized.
- **Feature Set**:
  - Numeric (3): `tenure`, `MonthlyCharges`, `TotalCharges` (Standardized).
  - Categorical (16): `gender`, `SeniorCitizen`, `Partner`, `Dependents`, `PhoneService`, `MultipleLines`, `InternetService`, `OnlineSecurity`, `OnlineBackup`, `DeviceProtection`, `TechSupport`, `StreamingTV`, `StreamingMovies`, `Contract`, `PaperlessBilling`, `PaymentMethod` (One-Hot Encoded).

---

## 4. Evaluation & Comparison

Both candidates were evaluated on a 5-fold Stratified Cross-Validation regime and tested on the identical held-out test split (1,409 records):

| Model Candidate | 5-Fold CV ROC-AUC | Test ROC-AUC | Test Recall (Churned) | Test Precision | Test F1-Score | Test Accuracy |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Random Forest (Selected)** | **0.8472 (±0.0096)** | **0.8426** | **0.7941** | **0.5247** | **0.6319** | **75.44%** |
| Logistic Regression | 0.8460 (±0.0124) | 0.8415 | 0.7834 | 0.5043 | 0.6136 | 73.81% |

### Confusion Matrix (Test Set: N = 1,409)
| Actual \ Predicted | Predicted Retained | Predicted Churned |
| :--- | :---: | :---: |
| **Actual Retained (1,035)** | **766** (TN) | **269** (FP) |
| **Actual Churned (374)** | **77** (FN) | **297** (TP) |

- **Sensitivity / Recall for Churners**: **79.41%** (catches ~8 out of 10 at-risk customers).
- **Specificity**: **74.01%** (correctly confirms retained customers).

---

## 5. Top Feature Importances
Derived from Random Forest Gini impurity reduction:

1. `Contract_Month-to-month` (14.45%): Strongest indicator of churn vulnerability.
2. `tenure` (12.01%): Shorter tenures correlate heavily with higher churn propensity.
3. `Contract_Two year` (8.96%): Strongest anchor for long-term customer retention.
4. `TotalCharges` (7.91%): Cumulative customer spend footprint.
5. `OnlineSecurity_No` (7.14%): Absence of security services increases attrition.
6. `MonthlyCharges` (6.87%): Price sensitivity indicator.
7. `TechSupport_No` (6.54%): Lack of technical assistance elevates dissatisfaction.
8. `InternetService_Fiber optic` (5.92%): Higher pricing pressure segment.

---

## 6. Caveats & Ethical Considerations
- **Demonstration Dataset**: Trained on the IBM Telco demonstration dataset. Must be retrained or fine-tuned before deployment on live carrier production telemetry.
- **Fairness & Bias**: Demographic variables (`gender`, `SeniorCitizen`, `Partner`, `Dependents`) are included for churn pattern analysis. In production environments, sensitive attributes should be monitored to ensure non-discriminatory retention policy execution.
- **Inference Performance**: Pipeline execution runs sub-10ms for single inference and sub-150ms for batch loads up to 1,000 records.
