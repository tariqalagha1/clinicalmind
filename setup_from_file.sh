#!/bin/bash
# Secure setup script that reads API key from file

FILE="ENTER_API_KEY_HERE.txt"
ENV_FILE="backend/.env"

echo "========================================"
echo "OpenAI API Key Setup from File"
echo "========================================"
echo ""

# Check if file exists
if [ ! -f "$FILE" ]; then
    echo "❌ Error: $FILE not found!"
    exit 1
fi

# Extract API key from file (look for sk- pattern)
API_KEY=$(grep -o 'sk-[a-zA-Z0-9]*' "$FILE" | head -1)

if [ -z "$API_KEY" ] || [ "$API_KEY" = "sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" ]; then
    echo "❌ Error: No valid API key found in $FILE"
    echo ""
    echo "Please:"
    echo "1. Open $FILE"
    echo "2. Replace 'sk-xxxxxxxx...' with your actual OpenAI API key"
    echo "3. Save the file"
    echo "4. Run this script again"
    exit 1
fi

# Create backend .env if not exists
if [ ! -f "$ENV_FILE" ]; then
    echo "Creating $ENV_FILE..."
    touch "$ENV_FILE"
fi

# Remove old API key if exists
if grep -q "OPENAI_API_KEY" "$ENV_FILE"; then
    sed -i.bak '/OPENAI_API_KEY/d' "$ENV_FILE" 2>/dev/null || sed -i '/OPENAI_API_KEY/d' "$ENV_FILE"
    rm -f "$ENV_FILE.bak" 2>/dev/null
fi

# Add new API key
echo "" >> "$ENV_FILE"
echo "# OpenAI Real-Time API Configuration" >> "$ENV_FILE"
echo "OPENAI_API_KEY=$API_KEY" >> "$ENV_FILE"
echo "OPENAI_REALTIME_MODEL=gpt-4o-realtime-preview-2024-10-01" >> "$ENV_FILE"

# Secure the .env file
chmod 600 "$ENV_FILE"

echo "✅ API key configured successfully!"
echo ""
echo "Key stored in: $ENV_FILE"
echo ""

# Delete the temporary file for security
echo "🗑️  Deleting temporary file for security..."
rm -f "$FILE"

echo ""
echo "========================================"
echo "NEXT STEPS:"
echo "========================================"
echo ""
echo "1. Restart the backend server:"
echo "   pkill -f 'uvicorn app.main'"
echo "   cd backend && source venv/bin/activate"
echo "   uvicorn app.main:app --reload --host 0.0.0.0 --port 8001"
echo ""
echo "2. Refresh your browser at http://localhost:3001"
echo ""
echo "3. Click 'AI مساعد' to start voice conversation"
echo ""
echo "========================================"
