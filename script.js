import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { createUserWithEmailAndPassword, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { addDoc, collection, doc, getDoc, getDocs, getFirestore, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// ==========================================
// FIREBASE CONFIGURATION
// TODO: Replace with your own Firebase config keys
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyCryE-JCTCaJ1EXA85AnkhJFB2bLtM8GyE",
    authDomain: "campusfind-d7d60.firebaseapp.com",
    projectId: "campusfind-d7d60",
    storageBucket: "campusfind-d7d60.firebasestorage.app",
    messagingSenderId: "651162034028",
    appId: "1:651162034028:web:2f3e0c77a8f02d9b8e1d49",
    measurementId: "G-ZV4WWJ8CKK"
}

// Initialize Firebase
let app, auth, db;

try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
} catch (e) {
    console.error("Firebase init error. Did you add your config?", e);
    showToast("Error: Firebase config missing. Check console.");
}

// DOM Elements
const authSection = document.getElementById('auth-section');
const dashboardSection = document.getElementById('dashboard-section');
const googleLoginBtn = document.getElementById('google-login-btn');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const showLoginBtn = document.getElementById('show-login-btn');
const showSignupBtn = document.getElementById('show-signup-btn');
const logoutBtn = document.getElementById('logout-btn');
const userNameDisplay = document.getElementById('user-name');
const tabBtns = document.querySelectorAll('.tab-btn');
const views = document.querySelectorAll('.view');
const reportForm = document.getElementById('report-form');
const lostItemsGrid = document.getElementById('lost-items-grid');
const foundItemsGrid = document.getElementById('found-items-grid');

// Chat Elements
const chatModal = document.getElementById('chat-modal');
const closeChatBtn = document.getElementById('close-chat-btn');
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const chatAvatar = document.getElementById('chat-avatar');
const chatUsername = document.getElementById('chat-username');

// Chat List Elements
const chatListModal = document.getElementById('chat-list-modal');
const chatListContainer = document.getElementById('chat-list-container');
const closeChatListBtn = document.getElementById('close-chat-list-btn');

// Complete Profile Elements
const completeProfileModal = document.getElementById('complete-profile-modal');
const completeProfileForm = document.getElementById('complete-profile-form');

// State
let currentUser = null;
let currentChatId = null;
let chatUnsubscribe = null;

// ==========================================
// AUTHENTICATION
// ==========================================

// Toggle Auth Forms
if (showLoginBtn && showSignupBtn) {
    showLoginBtn.addEventListener('click', () => {
        loginForm.classList.add('active-form');
        loginForm.classList.remove('hidden');
        signupForm.classList.remove('active-form');
        signupForm.classList.add('hidden');
        showLoginBtn.classList.add('active');
        showSignupBtn.classList.remove('active');
    });

    showSignupBtn.addEventListener('click', () => {
        signupForm.classList.add('active-form');
        signupForm.classList.remove('hidden');
        loginForm.classList.remove('active-form');
        loginForm.classList.add('hidden');
        showSignupBtn.classList.add('active');
        showLoginBtn.classList.remove('active');
    });
}

// Google Login
if (googleLoginBtn) {
    googleLoginBtn.addEventListener('click', async () => {
        const provider = new GoogleAuthProvider();
        try {
            await signInWithPopup(auth, provider);
            showToast("Logged in successfully!");
        } catch (error) {
            console.error(error);
            showToast("Login failed: " + error.message);
        }
    });
}

// Email Login
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            await signInWithEmailAndPassword(auth, email, password);
            showToast("Welcome back!");
        } catch (error) {
            showToast("Login failed: " + error.message);
        }
    });
}

// Signup
if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;
        const name = document.getElementById('signup-name').value;
        const dept = document.getElementById('signup-dept').value;
        const year = document.getElementById('signup-year').value;
        const avatar = document.getElementById('signup-avatar').value || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            // Update Auth Profile
            await updateProfile(user, {
                displayName: name,
                photoURL: avatar
            });

            // Save to Firestore
            await setDoc(doc(db, "users", user.uid), {
                uid: user.uid,
                name: name,
                email: email,
                dept: dept,
                year: year,
                avatar: avatar,
                createdAt: serverTimestamp()
            }, { merge: true }); // Merge to avoid overwriting if exists

            // Check if profile is complete
            checkProfileCompletion(user.uid);

            showToast("Account created! Welcome, " + name);
        } catch (error) {
            showToast("Signup failed: " + error.message);
        }
    });
}

// Logout
if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
        signOut(auth);
        showToast("Logged out");
    });
}

// Auth State Observer
if (auth) {
    onAuthStateChanged(auth, (user) => {
        currentUser = user;
        if (user) {
            authSection.classList.add('hidden');
            dashboardSection.classList.remove('hidden');
            userNameDisplay.textContent = user.displayName || user.email.split('@')[0];
            checkProfileCompletion(user.uid);
            initDashboard();
        } else {
            authSection.classList.remove('hidden');
            dashboardSection.classList.add('hidden');
        }
    });
}

// ==========================================
// DASHBOARD LOGIC
// ==========================================

// Tab Switching
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        // Remove active class from all tabs
        tabBtns.forEach(b => b.classList.remove('active'));
        // Add active to clicked
        btn.classList.add('active');

        // Hide all views
        views.forEach(v => v.classList.remove('active-view'));
        // Show target view
        const targetId = btn.dataset.tab + '-view';
        document.getElementById(targetId).classList.add('active-view');
    });
});

function initDashboard() {
    subscribeToItems('lost', lostItemsGrid);
    subscribeToItems('found', foundItemsGrid);
}

// Real-time Firestore Listener
function subscribeToItems(type, container) {
    if (!db) return;

    const q = query(
        collection(db, "items"),
        where("type", "==", type),
        orderBy("createdAt", "desc")
    );

    onSnapshot(q, (snapshot) => {
        container.innerHTML = ''; // Clear current
        if (snapshot.empty) {
            container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-dim); padding: 40px;">No ${type} items reported yet.</div>`;
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            // Pass doc.id to createItemCard
            const card = createItemCard({ ...data, id: doc.id });
            container.appendChild(card);
        });
    }, (error) => {
        console.error("Error getting documents: ", error);
        // If permission denied, it might be rules issue
        if (error.code === 'permission-denied') {
            container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: #ef4444;">Error: Permission denied. Check Firestore rules.</div>`;
        }
    });
}

function createItemCard(data) {
    const div = document.createElement('div');
    div.className = 'item-card';

    const dateStr = data.date ? new Date(data.date).toLocaleDateString() : 'Unknown date';
    const isOwner = currentUser && data.userId === currentUser.uid;

    // Claim Button Logic: Only for Found items, not owner, and logged in
    let actionBtn = '';
    if (data.type === 'found' && currentUser) {
        if (isOwner) {
            if (data.status !== 'returned') {
                // Owner View: Show "Mark as Returned" and "View Chats"
                const viewChatsBtnId = `view-chats-${data.id}`;
                actionBtn = `
                <div style="display: flex; gap: 10px; margin-top: 15px;">
                    <button class="btn btn-secondary" style="flex: 1;" onclick="window.markAsReturned('${data.id}')">
                        <i class="ph ph-check-circle"></i> Returned
                    </button>
                    <button id="${viewChatsBtnId}" class="btn btn-primary" style="flex: 1;" onclick="window.openChatList('${data.id}')">
                        <i class="ph ph-chats"></i> Chats
                    </button>
                </div>`;

                // Subscribe to unread count for this item
                subscribeToUnreadCount(data.id, viewChatsBtnId);

            } else {
                div.classList.add('returned');
                actionBtn = `<div style="margin-top: 15px; text-align: center; color: #10b981; font-weight: bold;">
                    <i class="ph ph-check"></i> Returned to Owner
                 </div>`;
            }
        } else if (data.status !== 'returned') {
            actionBtn = `<button class="btn btn-primary btn-block" style="margin-top: 15px;" onclick="window.claimItem('${data.id}', '${data.userId}', '${escapeHtml(data.title)}')">
                <i class="ph ph-hand-waving"></i> Claim Item
            </button>`;
        } else {
            div.classList.add('returned');
            actionBtn = `<div style="margin-top: 15px; text-align: center; color: var(--text-dim);">
                <i class="ph ph-lock-key"></i> Item Returned
             </div>`;
        }
    }

    div.innerHTML = `
        <span class="item-tag tag-${data.type}">${data.type}</span>
        <h3 class="item-title">${escapeHtml(data.title)}</h3>
        <p class="item-desc">${escapeHtml(data.description)}</p>
        <div class="item-meta">
            <div class="meta-row">
                <i class="ph ph-map-pin"></i>
                <span>${escapeHtml(data.location)}</span>
            </div>
            <div class="meta-row">
                <i class="ph ph-calendar-blank"></i>
                <span>${dateStr}</span>
            </div>
            ${data.contact ? `
            <div class="meta-row">
                <i class="ph ph-address-book"></i>
                <span>${escapeHtml(data.contact)}</span>
            </div>` : ''}
        </div>
        ${actionBtn}
    `;
    return div;
}

// Make claimItem global so onclick works
window.claimItem = async (itemId, finderId, itemTitle) => {
    if (!currentUser) return;

    try {
        // Check if chat already exists (optional, skipping for speed - just create new or find by query)
        // For simplicity, we'll query if a chat exists between these 2 for this item
        const q = query(collection(db, "chats"),
            where("participants", "array-contains", currentUser.uid),
            where("itemId", "==", itemId)
        );

        const snapshot = await getDocs(q);
        let chatId;

        if (!snapshot.empty) {
            chatId = snapshot.docs[0].id;
        } else {
            // Create new chat
            const chatDoc = await addDoc(collection(db, "chats"), {
                participants: [currentUser.uid, finderId],
                itemId: itemId,
                itemTitle: itemTitle,
                startedBy: currentUser.uid,
                startedAt: serverTimestamp(),
                lastMessage: "Chat started",
                lastMessageTime: serverTimestamp(),
                readBy: {
                    [currentUser.uid]: serverTimestamp()
                }
            });
            chatId = chatDoc.id;
        }

        // Get Finder's Email for Mailto
        const finderDoc = await getDoc(doc(db, "users", finderId));
        let finderEmail = "";
        if (finderDoc.exists()) {
            finderEmail = finderDoc.data().email;
        }

        // Open Mail Client
        if (finderEmail) {
            const subject = `Claiming Item: ${itemTitle}`;
            const body = `Hi, I believe the ${itemTitle} you found belongs to me. Can we meet?`;
            window.open(`mailto:${finderEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
        }

        // Open Chat UI
        openChat(chatId, finderId, itemTitle);

    } catch (error) {
        console.error("Error claiming item:", error);
        showToast("Error starting claim: " + error.message);
    }
}

window.markAsReturned = async (itemId) => {
    if (!currentUser) return;
    if (!confirm("Are you sure you want to mark this item as returned? This cannot be undone.")) return;

    try {
        await setDoc(doc(db, "items", itemId), {
            status: 'returned',
            updatedAt: serverTimestamp()
        }, { merge: true });
        showToast("Item marked as returned!");
    } catch (error) {
        console.error("Error marking as returned:", error);
        showToast("Error updating item: " + error.message);
    }
};

// Check Profile Completion
async function checkProfileCompletion(uid) {
    try {
        const docSnap = await getDoc(doc(db, "users", uid));
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (!data.dept || !data.year) {
                completeProfileModal.classList.remove('hidden');
            }
        }
    } catch (error) {
        console.error("Error checking profile:", error);
    }
}

// Complete Profile Form
if (completeProfileForm) {
    completeProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser) return;

        const dept = document.getElementById('complete-dept').value;
        const year = document.getElementById('complete-year').value;
        const phone = document.getElementById('complete-phone').value;

        try {
            await setDoc(doc(db, "users", currentUser.uid), {
                dept: dept,
                year: year,
                phone: phone
            }, { merge: true });

            completeProfileModal.classList.add('hidden');
            showToast("Profile updated!");
        } catch (error) {
            console.error("Error updating profile:", error);
            showToast("Error updating profile: " + error.message);
        }
    });
}

// ==========================================
// CHAT LOGIC
// ==========================================



closeChatBtn.addEventListener('click', () => {
    chatModal.classList.add('hidden');
    if (chatUnsubscribe) chatUnsubscribe();
    currentChatId = null;
});

chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentChatId || !messageInput.value.trim()) return;

    const text = messageInput.value.trim();
    messageInput.value = '';

    try {
        await addDoc(collection(db, "chats", currentChatId, "messages"), {
            text: text,
            senderId: currentUser.uid,
            createdAt: serverTimestamp()
        });

        // Update last message in chat doc
        await setDoc(doc(db, "chats", currentChatId), {
            lastMessage: text,
            lastMessageTime: serverTimestamp(),
            readBy: {
                [currentUser.uid]: serverTimestamp()
            }
        }, { merge: true });

    } catch (error) {
        console.error("Error sending message:", error);
        showToast("Failed to send message");
    }
});

// Chat List Logic
window.openChatList = (itemId) => {
    chatListModal.classList.remove('hidden');
    chatListContainer.innerHTML = '<div class="loading-spinner"><i class="ph ph-spinner ph-spin"></i></div>';

    const q = query(collection(db, "chats"),
        where("itemId", "==", itemId),
        orderBy("lastMessageTime", "desc")
    );

    onSnapshot(q, async (snapshot) => {
        chatListContainer.innerHTML = '';
        if (snapshot.empty) {
            chatListContainer.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-dim);">No conversations yet.</div>';
            return;
        }

        for (const docSnap of snapshot.docs) {
            const chat = docSnap.data();
            const otherUserId = chat.participants.find(uid => uid !== currentUser.uid);

            // Fetch other user details
            let otherUser = { name: "User", avatar: "https://ui-avatars.com/api/?name=User&background=random" };
            try {
                const userSnap = await getDoc(doc(db, "users", otherUserId));
                if (userSnap.exists()) otherUser = userSnap.data();
            } catch (e) { console.error(e); }

            // Check unread status
            const lastRead = chat.readBy && chat.readBy[currentUser.uid] ? chat.readBy[currentUser.uid].toDate() : new Date(0);
            const lastMsgTime = chat.lastMessageTime ? chat.lastMessageTime.toDate() : new Date();
            const isUnread = lastMsgTime > lastRead;

            const div = document.createElement('div');
            div.className = `chat-list-item ${isUnread ? 'unread' : ''}`;
            div.onclick = () => {
                openChat(docSnap.id, otherUserId, chat.itemTitle);
                // Mark as read immediately in UI (backend update happens in openChat)
                div.classList.remove('unread');
                const dot = div.querySelector('.unread-dot');
                if (dot) dot.remove();
            };

            div.innerHTML = `
                <img src="${otherUser.avatar}" class="chat-list-avatar" alt="${otherUser.name}">
                <div class="chat-list-info">
                    <div class="chat-list-name">${escapeHtml(otherUser.name)}</div>
                    <div class="chat-list-preview">${escapeHtml(chat.lastMessage)}</div>
                </div>
                ${isUnread ? '<div class="unread-dot"></div>' : ''}
            `;
            chatListContainer.appendChild(div);
        }
    });
};

closeChatListBtn.addEventListener('click', () => {
    chatListModal.classList.add('hidden');
});

// Unread Count Listener
function subscribeToUnreadCount(itemId, btnId) {
    const q = query(collection(db, "chats"), where("itemId", "==", itemId));

    onSnapshot(q, (snapshot) => {
        let unreadCount = 0;
        snapshot.forEach(doc => {
            const chat = doc.data();
            const lastRead = chat.readBy && chat.readBy[currentUser.uid] ? chat.readBy[currentUser.uid].toDate() : new Date(0);
            const lastMsgTime = chat.lastMessageTime ? chat.lastMessageTime.toDate() : new Date();
            if (lastMsgTime > lastRead) {
                unreadCount++;
            }
        });

        const btn = document.getElementById(btnId);
        if (btn) {
            // Remove existing badge
            const existingBadge = btn.querySelector('.btn-badge');
            if (existingBadge) existingBadge.remove();

            if (unreadCount > 0) {
                const badge = document.createElement('span');
                badge.className = 'btn-badge';
                badge.textContent = unreadCount;
                btn.appendChild(badge);
            }
        }
    });
}

// ==========================================
// CHAT LOGIC
// ==========================================

function openChat(chatId, otherUserId, title) {
    currentChatId = chatId;
    chatModal.classList.remove('hidden');

    // Setup Header (Fetch other user info if possible, else placeholder)
    getDoc(doc(db, "users", otherUserId)).then(docSnap => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            chatUsername.textContent = data.name;
            chatAvatar.src = data.avatar;
        } else {
            chatUsername.textContent = "Campus User";
            chatAvatar.src = "https://ui-avatars.com/api/?name=User&background=random";
        }
    });

    // Mark as read
    setDoc(doc(db, "chats", chatId), {
        readBy: {
            [currentUser.uid]: serverTimestamp()
        }
    }, { merge: true });

    // Subscribe to messages
    if (chatUnsubscribe) chatUnsubscribe();

    const q = query(collection(db, "chats", chatId, "messages"), orderBy("createdAt", "asc"));

    chatUnsubscribe = onSnapshot(q, (snapshot) => {
        chatMessages.innerHTML = '';
        snapshot.forEach(doc => {
            const msg = doc.data();
            const div = document.createElement('div');
            div.className = `message ${msg.senderId === currentUser.uid ? 'sent' : 'received'}`;
            div.textContent = msg.text;
            chatMessages.appendChild(div);
        });
        // Scroll to bottom
        chatMessages.scrollTop = chatMessages.scrollHeight;
    });
}

// Report Form Submission
if (reportForm) {
    reportForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!currentUser) {
            showToast("You must be logged in to report.");
            return;
        }

        const formData = {
            type: document.querySelector('input[name="type"]:checked').value,
            title: document.getElementById('item-title').value,
            description: document.getElementById('item-desc').value,
            location: document.getElementById('item-location').value,
            date: document.getElementById('item-date').value,
            contact: document.getElementById('item-contact').value,
            userId: currentUser.uid,
            userEmail: currentUser.email,
            createdAt: serverTimestamp()
        };

        try {
            await addDoc(collection(db, "items"), formData);
            showToast("Report submitted successfully!");
            reportForm.reset();
            // Switch to the relevant tab to see the new item
            document.querySelector(`.tab-btn[data-tab="${formData.type}"]`).click();
        } catch (error) {
            console.error("Error adding document: ", error);
            showToast("Error submitting report: " + error.message);
        }
    });
}

// ==========================================
// UTILITIES
// ==========================================

function showToast(message) {
    const toast = document.getElementById('toast');
    const msg = document.getElementById('toast-message');
    msg.textContent = message;

    toast.classList.remove('hidden');
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}