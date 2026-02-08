from flask import Flask, render_template, request, jsonify
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import os

# Initialize Flask app
app = Flask(__name__)

# Database Configuration
# Using SQLite for simplicity and zero-conf
db_path = os.path.join(os.path.abspath(os.path.dirname(__file__)), 'moods.db')
app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{db_path}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

# Database Model
class MoodEntry(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    mood = db.Column(db.String(50), nullable=False)  # e.g., 'Happy', 'Sad', 'Neutral'
    note = db.Column(db.String(200), nullable=True)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'mood': self.mood,
            'note': self.note,
            'timestamp': self.timestamp.isoformat()
        }

# Create database tables
with app.app_context():
    db.create_all()

# Routes
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/moods', methods=['GET', 'POST'])
def handle_moods():
    if request.method == 'POST':
        data = request.json
        if not data or 'mood' not in data:
            return jsonify({'error': 'Mood is required'}), 400
        
        new_entry = MoodEntry(
            mood=data['mood'],
            note=data.get('note', '')
        )
        db.session.add(new_entry)
        db.session.commit()
        return jsonify(new_entry.to_dict()), 201
    
    else:  # GET
        # Get all moods, customized order by newest first
        moods = MoodEntry.query.order_by(MoodEntry.timestamp.desc()).all()
        return jsonify([mood.to_dict() for mood in moods])

if __name__ == '__main__':
    app.run(debug=True)
