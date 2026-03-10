# ClinicalMind AI

![ClinicalMind AI](https://img.shields.io/badge/ClinicalMind-AI-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Status](https://img.shields.io/badge/status-active-brightgreen)

> **AI-Powered Clinical Orchestration Platform for Healthcare Professionals**

ClinicalMind AI is a comprehensive healthcare platform designed for doctors and nurses in Saudi Arabia and the GCC region. It leverages artificial intelligence to streamline clinical workflows, generate SOAP notes, analyze lab results, and facilitate shift handovers - all while maintaining PDPL compliance and CBAHI accreditation standards.

## Features

### Core Clinical Features

- **SOAP Note Generator** - AI-powered clinical note creation with bilingual support (Arabic/English)
- **Lab Summary Analyzer** - Intelligent analysis of lab results with critical value highlighting
- **Shift Handover Reports** - SBAR-format handover generation for nursing staff
- **Voice Assistant** - Real-time voice conversation with OpenAI GPT-4 for hands-free note taking

### API Management

- **My App API Keys** - Generate API keys for external developers to integrate with your platform
- **External API Settings** - Connect to OpenAI, Google Cloud, Azure Speech, and Anthropic Claude
- **Custom API Keys** - Add and manage API keys from any external application with usage limits
- **Circular Key Pool** - Advanced API key rotation system for enterprise customers

### User Experience

- **Bilingual Interface** - Full Arabic (RTL) and English (LTR) support
- **Dark Mode** - Easy on the eyes during night shifts
- **Responsive Design** - Works on desktop, tablet, and mobile devices
- **Keyboard Shortcuts** - Quick actions without mouse navigation
- **Auto-Save** - Never lose your work with automatic draft saving

### Security & Compliance

- **PDPL Compliant** - Saudi data protection law compliance
- **CBAHI Ready** - Central Board for Accreditation of Healthcare Institutions standards
- **HITL Checkpoints** - Human-in-the-loop approval for AI-generated content
- **Secure API Key Storage** - Encrypted storage for all API credentials
- **Audit Logging** - Complete trail of all actions for compliance

## Tech Stack

### Backend
- **FastAPI** - High-performance Python web framework
- **PostgreSQL** - Primary database with pgvector for embeddings
- **SQLAlchemy** - ORM for database operations
- **JWT Authentication** - Secure token-based auth
- **WebSocket Support** - Real-time updates and notifications

### Frontend
- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe development
- **Tailwind CSS** - Utility-first styling
- **Lucide React** - Modern icon library
- **Web Speech API** - Browser-based speech recognition

### AI/ML Integration
- **OpenAI GPT-4** - Real-time voice conversations and text generation
- **OpenAI Real-Time API** - WebRTC-based voice assistant
- **Whisper** - Speech-to-text transcription
- **LangChain** - Agent orchestration framework

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 18+
- PostgreSQL 14+ with pgvector extension
- OpenAI API key

### Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set up environment variables
cp .env.example .env
# Edit .env with your database URL and API keys

# Initialize database
python -c "from app.database import init_db, get_engine; init_db(get_engine())"

# Start server
uvicorn app.main:app --reload --port 8001
```

### Frontend Setup

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Set up environment
cp .env.example .env.local

# Start development server
npm run dev
```

### Access the Application

- Frontend: http://localhost:3001
- Backend API: http://localhost:8001
- API Documentation: http://localhost:8001/docs

## Project Structure

```
clinicalmind-ai/
├── backend/
│   ├── app/
│   │   ├── agents/           # AI agent implementations
│   │   ├── auth.py           # Authentication & RBAC
│   │   ├── database.py       # Database models
│   │   ├── main.py           # FastAPI application
│   │   ├── api_key_manager.py
│   │   ├── key_routes.py
│   │   └── key_management_routes.py
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── app/              # Next.js App Router
│   │   ├── components/       # React components
│   │   │   ├── soap-note.tsx
│   │   │   ├── voice-assistant.tsx
│   │   │   ├── external-api-settings.tsx
│   │   │   ├── my-app-api-keys.tsx
│   │   │   └── api-key-manager.tsx
│   │   └── lib/
│   ├── package.json
│   └── next.config.js
└── README.md
```

## API Endpoints

### Authentication
- `POST /auth/login` - User authentication
- `GET /auth/me` - Get current user

### Clinical Notes
- `POST /api/notes/generate` - Generate SOAP note
- `POST /api/notes/{id}/approve` - Approve and save note
- `GET /api/notes/patient/{id}` - Get patient notes

### Lab Analysis
- `POST /api/labs/analyze` - Analyze lab results
- `GET /api/labs/patient/{id}/summary` - Get lab summary

### Handovers
- `POST /api/handovers/generate` - Generate shift handover
- `POST /api/handovers/{id}/approve` - Approve handover

### API Key Management
- `POST /api/settings/external-api` - Save external API key
- `POST /api/settings/custom-api` - Save custom API key
- `GET /api/settings/custom-api` - List custom APIs
- `POST /api/realtime/token` - Get OpenAI Real-Time token

## Environment Variables

### Backend (.env)
```env
DATABASE_URL=postgresql://user:password@localhost:5435/clinicalmind
ADMIN_SECRET=your-admin-secret
OPENAI_API_KEY=sk-...
OPENAI_REALTIME_MODEL=gpt-4o-realtime-preview-2024-10-01
```

### Frontend (.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:8001
```

## User Roles & Permissions

| Role | Permissions |
|------|-------------|
| Physician | Read/Write notes, approve, view labs |
| Resident | Read/Write notes, view labs |
| Nurse | Read/Write handovers, view tasks |
| Charge Nurse | All nurse permissions + approve handovers |
| Admin | Full system access |

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- OpenAI for GPT-4 and Real-Time API
- FastAPI team for the excellent framework
- Next.js team for the React framework
- Healthcare professionals who provided feedback

## Support

For support, email support@clinicalmind.ai or join our Slack channel.

---

**Made with for Healthcare Professionals in the GCC Region**
