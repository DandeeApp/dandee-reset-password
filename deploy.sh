#!/bin/bash

# 🚀 Dandee Password Reset Page - GitHub Deployment Script
# This script will push your reset password page to GitHub

echo "🚀 Dandee Password Reset - GitHub Deployment"
echo "=============================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}📋 Step 1: Create GitHub Repository${NC}"
echo "----------------------------------------"
echo "1. Go to: https://github.com/new"
echo "2. Repository name: dandee-reset-password"
echo "3. Description: Password reset page for Dandee app"
echo "4. Select: Public ✅"
echo "5. Do NOT add README, .gitignore, or license (we already have files)"
echo "6. Click 'Create repository'"
echo ""
echo -e "${YELLOW}⏸️  Press Enter when you've created the repository...${NC}"
read -r

echo ""
echo -e "${BLUE}📝 Step 2: Enter Your GitHub Username${NC}"
echo "----------------------------------------"
echo -n "Your GitHub username: "
read -r GITHUB_USERNAME

if [ -z "$GITHUB_USERNAME" ]; then
    echo -e "${RED}❌ Error: GitHub username cannot be empty${NC}"
    exit 1
fi

echo ""
echo -e "${BLUE}🔗 Step 3: Connecting to GitHub${NC}"
echo "----------------------------------------"

# Navigate to the repository
cd /Users/robertnorrholm/Dandee/dandee-reset-password-repo || exit 1

# Set the remote
REPO_URL="https://github.com/${GITHUB_USERNAME}/dandee-reset-password.git"
echo "Setting remote URL: $REPO_URL"
git remote add origin "$REPO_URL" 2>/dev/null || git remote set-url origin "$REPO_URL"

echo ""
echo -e "${BLUE}🚀 Step 4: Pushing to GitHub${NC}"
echo "----------------------------------------"
echo "Pushing files to GitHub..."
echo ""

# Push to GitHub
if git push -u origin main 2>&1; then
    echo ""
    echo -e "${GREEN}✅ SUCCESS! Files pushed to GitHub!${NC}"
    echo ""
    echo -e "${BLUE}📦 Step 5: Enable GitHub Pages${NC}"
    echo "----------------------------------------"
    echo "1. Go to: https://github.com/${GITHUB_USERNAME}/dandee-reset-password/settings/pages"
    echo "2. Under 'Source', select: Branch 'main', folder '/ (root)'"
    echo "3. Click 'Save'"
    echo "4. Wait 1-2 minutes for deployment"
    echo ""
    echo -e "${GREEN}🌐 Your page will be available at:${NC}"
    echo "https://${GITHUB_USERNAME}.github.io/dandee-reset-password/"
    echo ""
    echo -e "${BLUE}📋 Next Steps:${NC}"
    echo "----------------------------------------"
    echo "1. Wait for GitHub Pages to deploy (1-2 minutes)"
    echo "2. Test your URL in browser"
    echo "3. Add these URLs to Supabase:"
    echo "   • https://${GITHUB_USERNAME}.github.io/dandee-reset-password/"
    echo "   • dandee://auth/password-reset"
    echo ""
    echo -e "${GREEN}🎉 All done! Your reset password page is live!${NC}"
    echo ""
else
    echo ""
    echo -e "${RED}❌ Push failed. This usually means:${NC}"
    echo "1. You haven't created the GitHub repository yet"
    echo "2. The repository name is incorrect"
    echo "3. You need to authenticate with GitHub"
    echo ""
    echo -e "${YELLOW}💡 Try this:${NC}"
    echo "1. Make sure you created: https://github.com/${GITHUB_USERNAME}/dandee-reset-password"
    echo "2. Run the push command manually:"
    echo "   cd /Users/robertnorrholm/Dandee/dandee-reset-password-repo"
    echo "   git push -u origin main"
    echo ""
fi
