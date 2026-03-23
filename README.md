# MediChat - Immersive Medical AI Assistant

MediChat is a specialized AI assistant for health and medical information, featuring an atmospheric, glassmorphic interface and a robust API key rotation system.

## 🌐 Running on GitHub (GitHub Pages)

This project is fully configured to be hosted for free on **GitHub Pages** using GitHub Actions.

### Step 1: Push to GitHub
1. Create a new repository on your GitHub account.
2. Push this project's code to your new repository's `main` or `master` branch.

### Step 2: Add Your API Keys to GitHub Secrets
Since this is a static site, the API keys are injected during the build process. **Do not commit your `.env` file.** Instead, use GitHub Secrets:
1. Go to your GitHub repository.
2. Click on **Settings** > **Secrets and variables** > **Actions**.
3. Click **New repository secret**.
4. Add your primary key with the Name: `GEMINI_API_KEY` and your actual key as the Secret.
5. *(Optional)* Add backup keys for the rotation system: `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, etc.

### Step 3: Enable GitHub Pages
1. Go to your repository **Settings**.
2. Click on **Pages** in the left sidebar.
3. Under **Build and deployment** > **Source**, select **GitHub Actions**.
4. The included `.github/workflows/deploy.yml` file will automatically trigger a build and deploy your site.
5. Once the Action finishes (check the "Actions" tab), your site will be live! The URL will be displayed in the deployment summary.

---

## 💻 Running Locally

If you want to run the project on your own computer:

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)

### 2. Installation
```bash
npm install
```

### 3. Environment Configuration
Copy the example environment file:
```bash
cp .env.example .env
```
Open `.env` and add your Gemini API keys:
```env
GEMINI_API_KEY="your_primary_key"
GEMINI_API_KEY_1="your_second_key"
```

### 4. Start Development Server
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## ✨ Features
- **Medical Specialization:** Tailored AI responses for health and medical queries.
- **Key Rotation:** Automatically switches between up to 6 API keys to avoid quota limits.
- **Fluid UI:** Immersive glassmorphism with smooth animations, custom scrollbars, and atmospheric backgrounds.
- **Responsive:** Optimized for mobile (iOS/Android) and desktop browsers with touch-action support.

## ⚠️ Disclaimer
MediChat is for educational and informational purposes only. It is not a substitute for professional medical advice, diagnosis, or treatment. Always seek the advice of your physician or other qualified health provider with any questions you may have regarding a medical condition.
