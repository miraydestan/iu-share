# 🎓 IUShare

**IUShare** is a mobile application designed for İstanbul University students to buy, sell, and share items within the university community.

The application aims to provide a student-focused platform where users can easily find items they need, create listings, and request items to borrow from other students.

---

## 📱 About the Project

Students often have items they no longer need or temporarily need but do not want to purchase. IUShare aims to make this process easier by creating a university-focused marketplace and sharing platform.

The application is designed specifically for the İstanbul University student community.

### Target Users

* İstanbul University students
* Students who want to buy or sell used items
* Students looking for items to borrow
* Students who want to communicate with other students about listings and requests

---

## ✨ Planned Features

* Student login
* Create and browse item listings
* Search and filter listings
* View listing details
* Create borrow requests
* Notifications for borrow requests
* Messaging between students
* Favorite listings
* Student profile
* Persistent data storage

> Features will be implemented progressively during the development process.

---

## Tech Stack

### Frontend

* **React Native**
* **Expo**
* **TypeScript**

### Backend

* **ASP.NET Core Web API** *(planned)*
* **PostgreSQL** *(planned)*

### Development Tools

* Git
* GitHub
* Visual Studio Code
* Expo Go

---

## Project Architecture

The planned application architecture is:

```text
React Native / Expo
        ↓
   REST API
        ↓
ASP.NET Core Web API
        ↓
   PostgreSQL
```

The mobile application will communicate with the backend through REST API endpoints. The backend will manage business logic and data access, while PostgreSQL will be used for persistent data storage.

---

## Project Structure

```text
iu-marketplace/
│
├── assets/
│   └── images/
│       └── iu-gate.jpg
│
├── src/
│   ├── app/
│   │   ├── index.tsx
│   │   ├── explore.tsx
│   │   └── _layout.tsx
│   │
│   ├── components/
│   ├── constants/
│   └── hooks/
│
├── package.json
├── tsconfig.json
└── README.md
```

---

## How to Run

### 1. Clone the Repository

```bash
git clone https://github.com/miraydestan/iu-share.git
cd iu-share
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Start the Expo Development Server

```bash
npx expo start
```

### 4. Run the Application

You can run the application using:

* **Expo Go** on a physical mobile device
* Android Emulator
* iOS Simulator
* Web browser

---

## 📸 Screenshots

Screenshots of the application will be added as the UI development progresses.

### Login Screen

*Coming soon.*

---

## Project Goal

The main goal of IUShare is to create a simple and useful digital platform for İstanbul University students where they can:

**Buy • Sell • Share • Borrow • Connect**

---

## 📚 Course

**Course:** Mobile Application Development
**Project Type:** Final Project
**Platform:** React Native / Expo

---

## 👩‍💻 Developer

**Miray Destan Yiğit**

Istanbul University
Management Information Systems (MIS)
