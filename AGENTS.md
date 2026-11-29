# AGENTS.md — ChurnIQ Permanent Project Rules

## 1. Operating Rules & Constraints
- **Stack**: React (JavaScript ES6+, Vite, No TypeScript), FastAPI (Python 3.11, Pydantic, Scikit-learn), Supabase (Auth + PostgreSQL).
- **Design System**: Modern Minimal SaaS Analytics (Inter font, Primary: `#0F766E`, Dark text: `#172033`, Border: `#E5E7EB`, BG: `#F7F9FC`).
- **No Fakes**: Never hardcode fake ML predictions or fabricate analytics. Real models and database records only.
- **Security**: Never expose Supabase service-role keys, DB passwords, or secrets in frontend code or git.
- **Incremental Delivery**: Work strictly phase-by-phase. Always verify before committing. One meaningful commit per phase milestone.
- **Preservation**: Never overwrite or delete existing working components without necessity. Preserve git modifications.

## 2. Environment & Execution
- **OS**: Windows (PowerShell).
- **Backend venv / Python**: Use `python` or `backend/.venv/Scripts/python.exe`.
- **Sandbox Boundary**:
  - Python scripts using scikit-learn DLLs, pytest loopback sockets, and uvicorn servers require `BypassSandbox: true` due to Windows Application Control and local network sandboxing.
  - Frontend builds (`npm run build`) run inside standard sandbox (`BypassSandbox: false`).
- **Low-Token Protocol**:
  - Refer to `NEXT_TASK.md` for current single actionable task.
  - Do not run full repository file dumps or scans.
  - Keep agent responses concise and focused on execution results.
