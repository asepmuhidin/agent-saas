# AI Agent as a Service (AI Agent SaaS)

A web-based platform that enables customers to access, configure, and manage AI-powered agents through a centralized customer portal.

## Overview

**AI Agent SaaS** is a Software as a Service (SaaS) platform designed to provide AI-powered assistant services to individual customers and businesses.

The platform allows customers to register, access a dashboard, explore available AI agents, and configure their preferred services without having to manage the underlying agent infrastructure themselves.

The long-term goal is to provide a scalable platform where multiple customers can use dedicated AI agents with their own configurations, credentials, and integrations.

## Key Features

### 1. Customer Management
- Customer registration and login.
- Secure password hashing.
- Customer account activation and status management.
- Session-based authentication.
- Customer dashboard.

### 2. AI Agent Catalog

Customers can explore and activate available AI agent services through the platform.

Planned and available agent categories include:

| AI Agent | Description |
|---|---|
| Email Assistant | Automates email-related tasks and communication. |
| Customer Service Assistant | Helps handle customer inquiries and support. |
| Sales Assistant | Supports sales activities and customer engagement. |
| Social Media Assistant | Assists with social media management. |
| WhatsApp Assistant | Provides AI-powered WhatsApp communication. |

Agent availability depends on the development and deployment status of each service.

### 3. Email Integration

The platform supports email account integration through:

- Google OAuth 2.0.
- Gmail API.
- Manual IMAP/SMTP configuration.
- Email connection testing.
- Encrypted credential storage.
- Email account disconnection.

### 4. Customer Portal

A centralized interface that allows customers to:

- Manage their accounts.
- View available AI agents.
- Configure agent services.
- Manage connected email accounts.
- Monitor service availability.

## Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js |
| Web Framework | Express.js 5 |
| Frontend | EJS, Bootstrap 5 |
| Database | MySQL |
| Authentication | Express Session |
| Password Security | bcrypt |
| Email Integration | Gmail API, Nodemailer, IMAP/SMTP |
| OAuth | Google OAuth 2.0 |
| Database Driver | mysql2 |

## Project Structure

```text
agent-saas/
|
├── public/
│   └── css/
│
├── src/
│   ├── app.js
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   └── services/
│
├── views/
│   ├── layouts/
│   └── ...
│
├── test-encryption.js
├── .gitignore
├── package.json
├── package-lock.json
├── LICENSE.md
└── README.md
```

## Installation

### Prerequisites

Make sure the following software is installed:

- Node.js
- npm
- MySQL Server
- Git

### 1. Clone Repository

```bash
git clone https://github.com/asepmuhidin/agent-saas.git

cd agent-saas
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment

Create a `.env` file in the project root directory.

Configure the required environment variables according to the application configuration, including:

- Database connection.
- Session security.
- Encryption key.
- Google OAuth credentials.
- Application settings.

**Important:** Never commit `.env` files, API keys, OAuth secrets, or customer credentials to the repository.

### 4. Configure MySQL

Create a MySQL database for the application.

Configure the database connection according to `src/config/database.js`.

Import or execute the database schema required by the application.

### 5. Run Application

Development mode:

```bash
npm run dev
```

Production mode:

```bash
npm start
```

Open the application in your browser using the configured application address.

## Security

Security is an important consideration in this platform.

Current security-related mechanisms include:

- Password hashing using bcrypt.
- Session-based authentication.
- Encrypted storage for sensitive credentials.
- OAuth-based Google authentication.
- Environment-based configuration.

Additional security controls should be implemented as the platform evolves.

## Development Roadmap

The project is being developed incrementally.

| Phase | Development Focus |
|---|---|
| Phase 1 | Core application, authentication, and customer portal. |
| Phase 2 | AI agent catalog and customer configuration. |
| Phase 3 | Email Assistant and Gmail integration. |
| Phase 4 | Integration with external AI agent infrastructure. |
| Phase 5 | Multi-customer agent management and isolation. |
| Phase 6 | Billing, subscriptions, and SaaS administration. |
| Phase 7 | Additional AI agent services and integrations. |

## Project Vision

The vision of AI Agent SaaS is to make AI automation accessible to businesses and individuals without requiring them to understand the technical complexity of AI agent infrastructure.

The platform aims to provide:

- Dedicated AI agents for each customer.
- Centralized customer management.
- Independent agent configurations.
- Secure third-party integrations.
- Scalable multi-tenant architecture.
- Subscription-based AI services.

## Repository

GitHub: https://github.com/asepmuhidin/agent-saas

## License

See [LICENSE.md](LICENSE.md) for license information.

---

**AI Agent SaaS**  
*Making AI Agents Accessible as a Service.*
