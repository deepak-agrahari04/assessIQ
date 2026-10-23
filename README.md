<div align="center">

# 🎯 AssessIQ

### AI-Powered Company Assessment and Interview Platform

*Create, validate, publish, and share candidate assessments, all from one place.*

<br/>

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![JWT](https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)

<br/>

[✨ Features](#-key-features) •
[🔄 Workflow](#-system-workflow) •
[🧰 Tech Stack](#-technology-stack) •
[🚀 Getting Started](#-installation-and-setup) •
[📏 Publishing Rules](#-assessment-publishing-rules) •
[🔮 Roadmap](#-future-enhancements)

</div>

---

## 📖 Project Overview

**AssessIQ** is a web-based assessment management platform that helps companies **create, organize, publish, and manage** candidate assessments through shareable links. It provides a structured workflow for assessment preparation and candidate participation, with company-specific access control and clear lifecycle management.

The system combines **draft management**, **question configuration**, **backend validation**, and **wallet-based publishing** to keep the assessment process organized and controlled.

---

## 🎯 Objectives

| | Objective |
|:-:|:--|
| 🏢 | Provide companies with a centralized platform for creating and managing assessments |
| 🧩 | Enable structured configuration and validation of assessment questions |
| 🔗 | Facilitate candidate participation through shareable assessment links |
| 💰 | Implement wallet-based publishing with balance verification |
| 🔐 | Maintain secure, company-specific access to assessment resources |
| 🔁 | Support lifecycle management through defined status transitions |

---

## ✨ Key Features

<table>
<tr>
<td width="50%" valign="top">

### 🏢 Company Assessment Management
- Create and maintain assessment drafts
- Configure assessment details and questions
- Update and manage existing assessments
- Publish after successful validation

</td>
<td width="50%" valign="top">

### ❓ Question Management
- Multiple-choice and coding questions
- Validation of MCQ options and correct answer
- Validation of visible sample and hidden evaluation test cases for coding questions

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 💳 Wallet-Based Publishing
- **₹100** publishing fee per assessment
- Wallet balance verified before publishing
- Publication blocked on insufficient balance

</td>
<td width="50%" valign="top">

### 🔁 Lifecycle Management
- Statuses: `Draft` · `Published` · `Active` · `Closed` · `Archived`
- Deletion restricted to draft assessments
- Every assessment linked to its owning company

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### 🔐 Access Control
- Authentication and authorization mechanisms
- Company assessment operations restricted to authorized owners
- Assessment data protected through backend validation and access checks

</td>
</tr>
</table>

---

## 🧰 Technology Stack

| Layer | Technology | Purpose |
|:--|:--|:--|
| 🎨 Frontend | **React.js** | User interface |
| ⚡ Tooling | **Vite** | Frontend development and build tooling |
| 🟢 Runtime | **Node.js** | Server-side JavaScript runtime |
| 🚂 Backend | **Express.js** | Backend API development |
| 🍃 Database | **MongoDB** | Data storage and management |
| 🔥 Services | **Firebase** | Authentication or supporting services, as configured |
| 🔑 Auth | **JSON Web Token (JWT)** | Authentication and access control, as implemented |

---

## 🔄 System Workflow

```mermaid
flowchart LR
    A([🏢 Company logs in]) --> B[📝 Create assessment draft]
    B --> C[⚙️ Configure details and questions]
    C --> D{✅ Backend validation}
    D -- Invalid --> C
    D -- Valid --> E{💰 Wallet balance ≥ ₹100?}
    E -- No --> F[⛔ Publishing blocked]
    E -- Yes --> G[🚀 Publish and charge ₹100]
    G --> H[🔗 Shareable link generated]
    H --> I([👤 Candidates take the assessment])
```

1. The company accesses the platform through the authorized interface.
2. The company creates an assessment and saves it as a draft.
3. Assessment details and questions are configured.
4. The backend validates the assessment structure and question requirements.
5. The system verifies the company's available wallet balance.
6. A publishing fee of ₹100 is charged when publishing succeeds.
7. The published assessment is made available to candidates through a shareable link.
8. Candidates access the assessment and participate according to the implemented candidate workflow.

---

## 🔁 Assessment Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Published: Validation + ₹100 fee
    Published --> Active
    Active --> Closed
    Closed --> Archived
    Draft --> [*]: Deleted
```

> [!NOTE]
> Only assessments in the **Draft** state can be deleted. The diagram shows the statuses the platform maintains; exact transition triggers depend on the implementation.

---

## 📁 Project Structure

```text
AssessIQ/
├── 🎨 client/                 # Frontend application
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
├── 🛠️ server/                 # Backend application
│   ├── config/
│   ├── models/
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── services/
│   ├── utils/
│   └── package.json
│
└── 📄 README.md
```

> [!TIP]
> Adjust this directory structure to match the actual repository.

---

## 📋 Prerequisites

- ✅ **Node.js** and **npm**
- ✅ **MongoDB** or a **MongoDB Atlas** database
- ✅ **Git**
- ✅ A modern web browser
- ✅ Required authentication and third-party service credentials, if applicable

---

## 🚀 Installation and Setup

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/deepak-agrahari04/assessIQ.git
cd AssessIQ
```

> Replace the placeholder with the actual repository URL.

### 2️⃣ Install Frontend Dependencies

```bash
cd client
npm install
```

### 3️⃣ Install Backend Dependencies

Open another terminal or return to the project root, then run:

```bash
cd server
npm install
```

### 4️⃣ Configure Environment Variables

Create a `.env` file in the `server` directory:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
CLIENT_URL=http://localhost:5173
```

Add any other variables your implementation needs, such as Firebase or email-service credentials.

> [!WARNING]
> **Never commit real secrets**, database credentials, private keys, or production `.env` files to a public repository. Keep sensitive values in environment variables.

### 5️⃣ Start the Backend

From the `server` directory, run the command defined in the backend's `package.json`. For example, if a `dev` script exists:

```bash
npm run dev
```

### 6️⃣ Start the Frontend

From the `client` directory:

```bash
npm run dev
```

Then open the local URL shown by Vite, typically:

```text
http://localhost:5173
```

> [!IMPORTANT]
> Make sure the database is reachable and that the configured frontend and backend URLs are correct.

---

## 📏 Assessment Publishing Rules

AssessIQ validates every assessment before it can be published.

| # | Rule | Status |
|:-:|:--|:-:|
| 1 | The assessment must contain the required information and valid questions | ✅ Required |
| 2 | Multiple-choice questions must have **exactly four options** and a valid correct-answer selection | ✅ Required |
| 3 | Coding questions need **at least two visible sample test cases** and **one hidden evaluation test case** | ✅ Required |
| 4 | The company wallet must cover the **₹100** publishing fee | ✅ Required |
| 5 | Only authorized company users may manage their own assessments | 🔐 Enforced |
| 6 | Only draft assessments may be deleted | 🗑️ Enforced |

These rules keep assessments consistent and prevent incomplete ones from being published.

---

## 🔒 Security Considerations

- 🔑 Authentication, authorization, and backend validation
- 🏢 Company-specific ownership checks on every assessment operation
- 🧬 Credentials stored securely in environment variables
- 🌐 Database access restricted to authorized connections

> [!CAUTION]
> Review and test all security measures before deploying to production.

---

## 🔮 Future Enhancements

- [ ] 📊 Advanced assessment analytics and candidate performance reports
- [ ] 🤖 Automated evaluation and scoring enhancements
- [ ] ⏰ Assessment scheduling and deadline management
- [ ] 📧 Email notifications and assessment reminders
- [ ] 🛡️ Enhanced monitoring, audit logs, and administrative reporting
- [ ] ⚡ Performance optimization for larger candidate volumes
- [ ] 🧠 Additional AI-assisted assessment creation and evaluation

> These are proposed developments and should not be read as existing features unless implemented.

---

## 🏁 Conclusion

AssessIQ provides a structured approach to company assessment management by combining assessment creation, question validation, controlled publishing, wallet-based fee verification, and company-specific access control in one web application.

The platform is a foundation for organizing candidate assessments and can be extended with reporting, automation, and evaluation capabilities as it evolves.

---

## 📜 License

Specify the applicable license before distributing this project publicly. If no license has been selected, the project should not be assumed to be open source under any particular license.

---

## 👨‍💻 Author

<div align="center">

**Deepak**

*AssessIQ: AI-Powered Company Assessment and Interview Platform*

[![GitHub](https://img.shields.io/badge/GitHub-deepak--agrahari04-181717?style=for-the-badge&logo=github)](https://github.com/deepak-agrahari04/assessIQ.git)

<br/>

⭐ *If you find this project useful, consider giving it a star!* ⭐

</div>
