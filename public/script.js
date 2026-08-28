document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const elements = {
        emailList: document.getElementById('email-list'),
        refreshBtn: document.getElementById('refresh-btn'),
        analyzeBtn: document.getElementById('analyze-btn'),
        searchInput: document.getElementById('search-input'),
        sortSelect: document.getElementById('sort-select'),
        navItems: document.querySelectorAll('.nav-item'),
        mobileMenuToggle: document.querySelector('.menu-toggle'),
        sidebar: document.querySelector('.sidebar'),

        // Stats
        statTotal: document.getElementById('stat-total'),
        statPriority: document.getElementById('stat-priority'),
        statReview: document.getElementById('stat-review'),
        statSecurity: document.getElementById('stat-security'),

        // Modal
        modal: document.getElementById('email-modal'),
        modalClose: document.querySelector('.modal-close'),
        analyzeOverlay: document.getElementById('analyze-overlay'),
        analyzeSteps: document.querySelectorAll('.analyze-steps li')
    };

    // State
    let emails = [];
    let currentFilter = 'all';
    let currentSearch = '';
    let currentSort = 'priority-desc';
    let refreshInterval;

    // Configuration - Note: API_BASE_URL should point to the Express backend.
    // When running locally, it's the current host.
    const API_BASE_URL = 'https://unread-email-analyzer.onrender.com';

    // In production, N8N_WEBHOOK_URL should ideally be an environment variable.
    // For this MVP, we fetch it via a config endpoint or hardcode for now. 
    // Since we can't expose env to client directly without a template engine or endpoint,
    // we will create a quick config fetch from the backend, or just hardcode as a fallback.
    // The prompt says "Use an environment variable for the frontend origin if appropriate" and "The actual values should be configurable."
    // Let's assume we can fetch it or we just use a placeholder that the user will update.
    let N8N_WEBHOOK_URL = 'https://waiyanhein.app.n8n.cloud/webhook/analyze-emails'; // Fallback

    // Initialize
    init();

    async function init() {
        setupEventListeners();

        // Initially show loading state
        renderLoadingState();

        // Fetch emails
        await fetchEmails();

        // Start auto-refresh (every 30 seconds)
        refreshInterval = setInterval(fetchEmails, 30000);
    }

    function setupEventListeners() {
        // Sidebar Filters
        elements.navItems.forEach(item => {
            item.addEventListener('click', (e) => {
                elements.navItems.forEach(nav => nav.classList.remove('active'));
                const btn = e.currentTarget;
                btn.classList.add('active');
                currentFilter = btn.dataset.filter;

                // Close sidebar on mobile after clicking
                if (window.innerWidth <= 768) {
                    elements.sidebar.classList.remove('open');
                }

                updateView();
            });
        });

        // Mobile Menu Toggle
        elements.mobileMenuToggle.addEventListener('click', () => {
            elements.sidebar.classList.toggle('open');
        });

        // Search
        elements.searchInput.addEventListener('input', (e) => {
            currentSearch = e.target.value.toLowerCase();
            updateView();
        });

        // Sort
        elements.sortSelect.addEventListener('change', (e) => {
            currentSort = e.target.value;
            updateView();
        });

        // Buttons
        elements.refreshBtn.addEventListener('click', () => {
            renderLoadingState();
            fetchEmails();
        });

        elements.analyzeBtn.addEventListener('click', handleAnalyzeEmails);

        // Modal Close
        elements.modalClose.addEventListener('click', closeModal);
        elements.modal.addEventListener('click', (e) => {
            if (e.target === elements.modal) closeModal();
        });
    }

    async function fetchEmails() {
        try {
            const response = await fetch(`${API_BASE_URL}/api/emails`);
            if (!response.ok) throw new Error('Network response was not ok');
            const data = await response.json();
            emails = data;
            updateView();
        } catch (error) {
            console.error('Error fetching emails:', error);
            renderErrorState();
        }
    }

    async function handleAnalyzeEmails() {

        elements.analyzeOverlay.classList.add('active');

        let step = 0;

        const stepInterval = setInterval(() => {

            if (step < elements.analyzeSteps.length) {

                elements.analyzeSteps.forEach(el => {
                    el.classList.remove('active');
                });

                for (let i = 0; i < step; i++) {
                    elements.analyzeSteps[i].classList.add('done');
                }

                elements.analyzeSteps[step].classList.add('active');

                step++;
            }

        }, 1500);

        try {

            console.log('Starting email analysis...');

            const response = await fetch('/api/analyze', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    action: 'analyze'
                })
            });

            const data = await response.json();

            console.log('Analysis response:', data);

            if (!response.ok) {
                throw new Error(
                    data.error || 'Failed to start email analysis'
                );
            }

            // Wait for n8n to process emails
            await new Promise(resolve =>
                setTimeout(resolve, 5000)
            );

            // Load newly analyzed emails
            await fetchEmails();

        } catch (error) {

            console.error('Analysis error:', error);

            alert(
                `Failed to start email analysis.\n\n${error.message}`
            );

        } finally {

            clearInterval(stepInterval);

            elements.analyzeOverlay.classList.remove('active');

            elements.analyzeSteps.forEach(el => {
                el.classList.remove('active', 'done');
            });

            elements.analyzeSteps[0].classList.add('active');
        }
    }

    function updateView() {
        // 1. Filter
        let filtered = emails.filter(email => {
            // Category/Tag filter
            if (currentFilter === 'important' && email.priority < 70) return false;
            if (currentFilter === 'needs-review' && email.action !== 'Review') return false;
            if (currentFilter === 'security' && !['Medium', 'High', 'Critical'].includes(email.threatLevel)) return false;
            if (currentFilter === 'spam' && email.category !== 'Spam') return false;

            // Search filter
            if (currentSearch) {
                const searchStr = `${email.sender} ${email.subject} ${email.summary} ${email.snippet} ${email.category}`.toLowerCase();
                if (!searchStr.includes(currentSearch)) return false;
            }

            return true;
        });

        // 2. Sort
        filtered.sort((a, b) => {
            if (currentSort === 'priority-desc') return b.priority - a.priority;
            if (currentSort === 'priority-asc') return a.priority - b.priority;
            if (currentSort === 'date-desc') return new Date(b.date) - new Date(a.date);
            if (currentSort === 'date-asc') return new Date(a.date) - new Date(b.date);
            return 0;
        });

        // 3. Render
        if (emails.length === 0) {
            renderEmptyState();
        } else if (filtered.length === 0) {
            renderNoResultsState();
        } else {
            renderEmailList(filtered);
        }

        // 4. Update Stats (always based on total fetched emails, not filtered)
        updateStats();
    }

    function updateStats() {
        elements.statTotal.textContent = emails.length;
        elements.statPriority.textContent = emails.filter(e => e.priority >= 70).length;
        elements.statReview.textContent = emails.filter(e => e.action === 'Review').length;
        elements.statSecurity.textContent = emails.filter(e => ['Medium', 'High', 'Critical'].includes(e.threatLevel)).length;
    }

    function renderEmailList(emailsToRender) {
        elements.emailList.innerHTML = '';

        emailsToRender.forEach(email => {
            const card = document.createElement('div');

            // Determine styling based on priority and threat
            let priClass = 'pri-low';
            if (email.priority >= 70) priClass = 'pri-high';
            else if (email.priority >= 40) priClass = 'pri-med';

            let threatClass = 'safe';
            if (email.threatLevel === 'Medium') threatClass = 'med';
            else if (email.threatLevel === 'High') threatClass = 'high';
            else if (email.threatLevel === 'Critical') threatClass = 'crit';

            let actionClass = email.action === 'Review' ? 'review' : '';

            card.className = `email-card ${priClass}`;
            card.innerHTML = `
                <div class="email-score-col">
                    <span class="email-score ${priClass}">${email.priority}</span>
                    <span class="email-score-label ${priClass}">${getPriorityLabel(email.priority)}</span>
                </div>
                <div class="email-content">
                    <div class="email-sender">${escapeHTML(email.sender)}</div>
                    <div class="email-subject">${escapeHTML(email.subject)}</div>
                    <div class="email-summary">${escapeHTML(email.summary)}</div>
                </div>
                <div class="email-meta">
                    <div class="email-date">${formatDate(email.date)}</div>
                    <div class="badges">
                        <span class="badge badge-cat">${escapeHTML(email.category)}</span>
                        <span class="badge badge-threat ${threatClass}">${escapeHTML(email.threatLevel)}</span>
                        <span class="badge badge-action ${actionClass}">${escapeHTML(email.action)}</span>
                    </div>
                </div>
            `;

            card.addEventListener('click', () => openModal(email));
            elements.emailList.appendChild(card);
        });
    }

    function openModal(email) {
        document.getElementById('modal-from').textContent = email.sender;
        document.getElementById('modal-subject').textContent = email.subject;
        document.getElementById('modal-date').textContent = formatDate(email.date);
        document.getElementById('modal-category').textContent = email.category;
        document.getElementById('modal-priority-score').textContent = `${email.priority} / 100`;
        document.getElementById('modal-threat').textContent = email.threatLevel;
        document.getElementById('modal-action').textContent = email.action;
        document.getElementById('modal-summary').textContent = email.summary;
        document.getElementById('modal-snippet').textContent = email.snippet || 'No snippet available.';

        // Apply colors to modal badges
        const actionBadge = document.getElementById('modal-action');
        actionBadge.className = `action-badge ${email.action === 'Review' ? 'review' : ''}`;

        elements.modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        elements.modal.classList.remove('active');
        document.body.style.overflow = '';
    }

    function renderEmptyState() {
        elements.emailList.innerHTML = `
            <div class="state-container">
                <i class="ph ph-envelope-open state-icon"></i>
                <h3>Your inbox is clear</h3>
                <p>No unread emails have been analyzed yet.<br>Run the AI analyzer to discover which messages actually deserve your attention.</p>
                <button class="btn btn-primary" onclick="document.getElementById('analyze-btn').click()">
                    <i class="ph ph-magic-wand"></i> Analyze New Emails
                </button>
            </div>
        `;
    }

    function renderNoResultsState() {
        elements.emailList.innerHTML = `
            <div class="state-container">
                <i class="ph ph-magnifying-glass state-icon"></i>
                <h3>No matching emails</h3>
                <p>No emails match your current filters and search criteria.</p>
            </div>
        `;
    }

    function renderLoadingState() {
        elements.emailList.innerHTML = `
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
            <div class="skeleton-card"></div>
        `;
    }

    function renderErrorState() {
        elements.emailList.innerHTML = `
            <div class="state-container">
                <i class="ph ph-warning-circle state-icon" style="color: var(--threat-crit);"></i>
                <h3>Unable to connect to MailMind API</h3>
                <p>Please check that the backend server is running.</p>
            </div>
        `;
    }

    // Utility functions
    function escapeHTML(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function formatDate(dateString) {
        if (!dateString) return '';
        const options = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
        return new Date(dateString).toLocaleDateString(undefined, options);
    }

    function getPriorityLabel(score) {
        if (score >= 80) return 'URGENT';
        if (score >= 70) return 'HIGH';
        if (score >= 40) return 'NORMAL';
        return 'LOW';
    }
});
