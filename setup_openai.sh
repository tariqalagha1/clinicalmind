#!/bin/bash
# Setup script for OpenAI Real-Time API integration

echo "=========================================="
echo "OpenAI Real-Time API Setup"
echo "=========================================="
echo ""

# Check if .env file exists
if [ -f "backend/.env" ]; then
    echo "Found existing backend/.env file"
else
    echo "Creating backend/.env file..."
    touch backend/.env
fi

# Prompt for API key
echo ""
echo "Please enter your OpenAI API key:"
echo "(You can get one from https://platform.openai.com/api-keys)"
read -s OPENAI_API_KEY

# Validate input
if [ -z "$OPENAI_API_KEY" ]; then
    echo "Error: API key cannot be empty"
    exit 1
fi

# Add to backend .env
if grep -q "OPENAI_API_KEY" backend/.env; then
    # Update existing key
    sed -i '' "s|OPENAI_API_KEY=.*|OPENAI_API_KEY=$OPENAI_API_KEY|" backend/.env 2>/dev/null || sed -i "s|OPENAI_API_KEY=.*|OPENAI_API_KEY=$OPENAI_API_KEY|" backend/.env
else
    # Add new key
    echo "" >> backend/.env
    echo "# OpenAI Configuration" >> backend/.env
    echo "OPENAI_API_KEY=$OPENAI_API_KEY" >> backend/.env
fi

# Also update frontend env for development
echo "OPENAI_API_KEY=$OPENAI_API_KEY" > frontend/.env.local

echo ""
echo "✅ OpenAI API key configured successfully!"
echo ""
echo "The key has been added to:"
echo "  - backend/.env (for server-side API calls)"
echo "  - frontend/.env.local (for development)"
echo ""
echo "Next steps:"
echo "  1. Restart the backend server"
echo "  2. Refresh the frontend page"
echo "  3. Click 'AI مساعد' button to start voice conversation"
echo ""
echo "Note: Make sure you have access to GPT-4 Real-Time API"
echo "      Visit https://platform.openai.com to check your access"
