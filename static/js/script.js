document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const moodBtns = document.querySelectorAll('.mood-btn');
    const noteInput = document.getElementById('mood-note');
    const logBtn = document.getElementById('log-mood-btn');
    const historyList = document.getElementById('mood-history-list');
    const currentDateEl = document.getElementById('current-date');

    // Face API Elements
    const videoResultContainer = document.getElementById('video-container');
    const video = document.getElementById('video-feed');
    const scanBtn = document.getElementById('scan-face-btn');
    const closeCameraBtn = document.getElementById('close-camera-btn');
    const statusText = document.getElementById('status-text');

    // State
    let selectedMood = null;
    let stream = null;
    let modelsLoaded = false;
    let isAutoLogging = false;

    // Initialize
    displayDate();
    fetchMoods();

    // Event Listeners
    moodBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            selectMood(btn.dataset.mood);
        });
    });

    logBtn.addEventListener('click', async () => {
        if (!selectedMood) return;
        const note = noteInput.value.trim();
        await logMood(selectedMood, note);
    });

    // Face Scan Logic
    scanBtn.addEventListener('click', async () => {
        videoResultContainer.style.display = 'block';
        scanBtn.style.display = 'none';

        if (!modelsLoaded) {
            statusText.textContent = 'Loading AI models...';
            try {
                await Promise.all([
                    faceapi.nets.tinyFaceDetector.loadFromUri('/static/models'),
                    faceapi.nets.faceExpressionNet.loadFromUri('/static/models')
                ]);
                modelsLoaded = true;
                statusText.textContent = 'Models loaded. Starting camera...';
            } catch (err) {
                console.error("Model load error", err);
                statusText.textContent = 'Error loading AI models.';
                return;
            }
        }

        startCamera();
    });

    closeCameraBtn.addEventListener('click', stopCamera);

    async function startCamera() {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: {} });
            video.srcObject = stream;
            isAutoLogging = false; // Reset flag
        } catch (err) {
            console.error(err);
            statusText.textContent = 'Camera access denied.';
        }
    }

    function stopCamera() {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            stream = null;
        }
        videoResultContainer.style.display = 'none';
        scanBtn.style.display = 'inline-block';
    }

    video.addEventListener('play', () => {
        const checkInterval = setInterval(async () => {
            if (video.paused || video.ended || !stream) {
                clearInterval(checkInterval);
                return;
            }

            if (isAutoLogging) return; // Prevent multiple logs

            const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions()).withFaceExpressions();

            if (detections.length > 0) {
                const expressions = detections[0].expressions;
                const bestExpression = Object.keys(expressions).reduce((a, b) => expressions[a] > expressions[b] ? a : b);

                // Map to our moods
                const moodMap = {
                    happy: 'Happy',
                    sad: 'Sad',
                    angry: 'Stressed',
                    neutral: 'Neutral',
                    surprised: 'Amazing',
                    disgusted: 'Stressed',
                    fearful: 'Stressed'
                };

                const matchedMood = moodMap[bestExpression];
                if (matchedMood) {
                    statusText.innerHTML = `Detected: <strong>${matchedMood}</strong>. Auto-logging...`;
                    isAutoLogging = true;
                    selectMood(matchedMood);

                    // Small delay to let user see "detected" state before it closes
                    setTimeout(async () => {
                        await logMood(matchedMood, `Auto-detected (${bestExpression})`);
                        stopCamera();
                    }, 500);
                }
            } else {
                statusText.textContent = 'Scanning for face...';
            }
        }, 500); // Check every 500ms
    });


    // Functions
    function displayDate() {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        currentDateEl.textContent = new Date().toLocaleDateString('en-US', options);
    }

    function selectMood(mood) {
        selectedMood = mood;
        moodBtns.forEach(b => {
            if (b.dataset.mood === mood) {
                b.classList.add('selected');
            } else {
                b.classList.remove('selected');
            }
        });

        logBtn.classList.add('active');
        logBtn.disabled = false;
    }

    function resetForm() {
        selectedMood = null;
        moodBtns.forEach(b => b.classList.remove('selected'));
        noteInput.value = '';
        logBtn.classList.remove('active');
        logBtn.disabled = true;
    }

    async function logMood(mood, note) {
        logBtn.textContent = 'Logging...';
        logBtn.disabled = true;

        try {
            const response = await fetch('/api/moods', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ mood: mood, note: note })
            });

            if (response.ok) {
                const newEntry = await response.json();
                addMoodToDOM(newEntry, true); // Add to top
                resetForm();
                // If auto-logged, maybe a toast or something? For now UI resets.
            } else {
                alert('Failed to log mood. Please try again.');
            }
        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred.');
        } finally {
            logBtn.textContent = 'Log Mood';
            // Disable if resetForm called, else active... 
            // resetForm disables it, so we are good.
        }
    }

    async function fetchMoods() {
        try {
            const response = await fetch('/api/moods');
            const moods = await response.json();
            historyList.innerHTML = '';
            moods.forEach(mood => addMoodToDOM(mood));
        } catch (error) {
            console.error('Error fetching moods:', error);
            historyList.innerHTML = '<p style="text-align:center; color:#666;">Failed to load history.</p>';
        }
    }

    function addMoodToDOM(mood, prepend = false) {
        const item = document.createElement('div');
        item.className = 'mood-item';

        const emojiMap = {
            'Amazing': '🤩',
            'Happy': '😊',
            'Neutral': '😐',
            'Sad': '😔',
            'Stressed': '😫'
        };

        const emoji = emojiMap[mood.mood] || '❓';
        const dateDate = new Date(mood.timestamp);
        const timeStr = dateDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const dateStr = dateDate.toLocaleDateString([], { month: 'short', day: 'numeric' });

        item.innerHTML = `
            <div class="mood-info">
                <div class="mood-emoji">${emoji}</div>
                <div class="mood-details">
                    <h4>${mood.mood}</h4>
                    <p>${mood.note || 'No note'}</p>
                </div>
            </div>
            <div class="mood-time">
                <div>${timeStr}</div>
                <div>${dateStr}</div>
            </div>
        `;

        if (prepend) {
            historyList.insertBefore(item, historyList.firstChild);
        } else {
            historyList.appendChild(item);
        }
    }
});
