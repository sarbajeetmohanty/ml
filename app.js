// ==========================================
// CONFIGURATION - REPLACE WITH YOUR DEPLOYED URL
// ==========================================
const CONFIG = {
    API_URL: 'https://script.google.com/macros/s/AKfycbybUTOjt76N3FaC6VKurqZ1aQWUqha_cO4gmv3bT3wKKJ5ZAm7fGCJxinZWdqgzeDE/exec', // Your deployed API URL
    CURRENCY: '?',
    MAX_RETRY: 3,
    RETRY_DELAY: 1000
};

// ==========================================
// GLOBAL VARIABLES
// ==========================================
let currentUser = null;
const THEMES = ['ocean', 'forest', 'sunset', 'midnight', 'berry', 'luxury'];

// ==========================================
// STATE MANAGEMENT
// ==========================================
const Store = {
    token: localStorage.getItem('sb_token'),
    user: JSON.parse(localStorage.getItem('sb_user') || 'null'),
    theme: localStorage.getItem('sb_theme') || 'ocean',
    mode: localStorage.getItem('sb_mode') || 'light',
    data: {
        sales: [],
        products: [],
        leads: [],
        expenses: [],
        users: []
    },
    currentPage: 'dashboard',
    isLoading: false,
    currentLeadFilter: 'all'
};

// ==========================================
// API CLIENT (CORS-FREE VERSION)
// Uses form-data instead of JSON to avoid CORS preflight
// With iframe fallback for maximum compatibility
// ==========================================
async function apiCall(action, data = {}, attempt = 1) {
    if (!navigator.onLine) {
        throw new Error('You are offline. Please check your connection.');
    }

    // CRITICAL FIX: Trim URL to avoid 404 from trailing spaces
    const url = CONFIG.API_URL.trim();
    
    try {
        // Try fetch first (works if CORS headers are properly set)
        const formData = new URLSearchParams();
        formData.append('action', action);
        formData.append('data', JSON.stringify(data));
        formData.append('token', Store.token || '');
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const response = await fetch(url, {
            method: 'POST',
            body: formData,
            signal: controller.signal,
            mode: 'cors', // Explicitly request CORS
            credentials: 'omit', // Don't send cookies
            // Content-Type will be set automatically to application/x-www-form-urlencoded
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error('API endpoint not found. Please check your Script URL in CONFIG.');
            }
            throw new Error(`Server error: ${response.status}`);
        }

        const result = await response.json();
        
        if (!result.success) {
            if (result.error && (result.error.includes('token') || result.error.includes('Authentication'))) {
                logout();
                throw new Error('Session expired. Please login again.');
            }
            throw new Error(result.error || 'Request failed');
        }

        return result;

    } catch (error) {
        // If CORS error, try iframe fallback method
        if (error.message.includes('CORS') || error.message.includes('Failed to fetch')) {
            console.warn('CORS issue detected, trying iframe fallback...');
            try {
                return await apiCallViaIframe(action, data);
            } catch (iframeError) {
                console.error('Iframe fallback also failed:', iframeError);
                throw new Error('Connection failed. Please redeploy your Google Apps Script with updated code.gs and ensure it\'s set to "Anyone" access.');
            }
        }
        
        // Retry logic for network errors
        if (attempt < CONFIG.MAX_RETRY && 
            (error.name === 'TypeError' || error.name === 'AbortError' || error.message.includes('network')) && 
            !error.message.includes('Session expired')) {
            
            console.warn(`Attempt ${attempt} failed, retrying...`);
            await new Promise(r => setTimeout(r, CONFIG.RETRY_DELAY * attempt));
            return apiCall(action, data, attempt + 1);
        }
        
        if (error.name === 'AbortError') {
            throw new Error('Request timeout. Please try again.');
        }
        
        throw error;
    }
}

// ==========================================
// IFRAME FALLBACK FOR CORS BYPASS
// Uses Google Apps Script's HTML serving to bypass CORS
// ==========================================
function apiCallViaIframe(action, data) {
    return new Promise((resolve, reject) => {
        console.log('[IFRAME] Starting iframe fallback for action:', action);
        
        // Create a unique callback name
        const callbackName = 'apiCallback_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        
        let responseReceived = false;
        let loadEventFired = false;
        
        // Create iframe first
        const iframe = document.createElement('iframe');
        iframe.name = callbackName;
        iframe.style.display = 'none';
        iframe.style.width = '1px';
        iframe.style.height = '1px';
        document.body.appendChild(iframe);
        
        // Create form
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = CONFIG.API_URL.trim();
        form.target = callbackName;
        form.style.display = 'none';
        form.acceptCharset = 'UTF-8';
        
        // Add form fields
        const fields = {
            action: action,
            data: JSON.stringify(data),
            token: Store.token || ''
        };
        
        for (const [key, value] of Object.entries(fields)) {
            const input = document.createElement('input');
            input.type = 'hidden';
            input.name = key;
            input.value = value;
            form.appendChild(input);
        }
        
        document.body.appendChild(form);
        
        // Set timeout - increased to 60 seconds for slow connections
        const timeout = setTimeout(() => {
            if (!responseReceived) {
                console.error('[IFRAME] Timeout after 60 seconds');
                cleanup();
                reject(new Error('Request timeout. Your Google Apps Script may not be deployed correctly. Please check deployment settings.'));
            }
        }, 60000);
        
        // Handle response via callback
        window[callbackName] = function(result) {
            if (responseReceived) return; // Prevent double handling
            responseReceived = true;
            
            console.log('[IFRAME] Callback received:', result);
            clearTimeout(timeout);
            cleanup();
            
            if (result && result.success) {
                resolve(result);
            } else {
                reject(new Error(result?.error || 'Request failed'));
            }
        };
        
        // Cleanup function
        function cleanup() {
            try {
                if (form.parentNode) form.parentNode.removeChild(form);
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
                delete window[callbackName];
            } catch (e) {
                console.error('[IFRAME] Cleanup error:', e);
            }
        }
        
        // Listen for iframe load - this is key for Google Apps Script
        let loadCount = 0;
        iframe.onload = function() {
            loadCount++;
            loadEventFired = true;
            
            console.log('[IFRAME] Load event fired, attempt:', loadCount);
            
            if (responseReceived) return; // Already handled
            
            // Wait a bit for the response to render
            setTimeout(() => {
                if (responseReceived) return;
                
                try {
                    // Try to read iframe content (will fail with CORS but worth trying)
                    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
                    const body = iframeDoc.body;
                    
                    if (body) {
                        const text = (body.textContent || body.innerText || '').trim();
                        console.log('[IFRAME] Content length:', text.length, 'First 200 chars:', text.substring(0, 200));
                        
                        if (text) {
                            try {
                                const result = JSON.parse(text);
                                responseReceived = true;
                                clearTimeout(timeout);
                                cleanup();
                                
                                console.log('[IFRAME] Parsed JSON result:', result);
                                
                                if (result.success) {
                                    resolve(result);
                                } else {
                                    reject(new Error(result.error || 'Request failed'));
                                }
                                return;
                            } catch (parseError) {
                                console.warn('[IFRAME] Failed to parse as JSON:', parseError.message);
                                
                                // Check if it looks like HTML
                                if (text.includes('<html') || text.includes('<!DOCTYPE')) {
                                    console.error('[IFRAME] Received HTML instead of JSON. Your Apps Script may be returning a web page.');
                                    responseReceived = true;
                                    clearTimeout(timeout);
                                    cleanup();
                                    reject(new Error('Google Apps Script returned HTML instead of JSON. Please ensure your script is deployed as a Web App.'));
                                    return;
                                }
                            }
                        }
                    }
                } catch (e) {
                    // CORS prevents reading - this is expected
                    console.log('[IFRAME] Cannot read iframe content (CORS):', e.message);
                    
                    // If we can't read the content, wait a bit more for callback
                    if (loadCount === 1) {
                        console.log('[IFRAME] Waiting for callback...');
                        // Callback might still fire, so we wait
                    } else {
                        // Second load without callback = probably an error
                        if (!responseReceived) {
                            responseReceived = true;
                            clearTimeout(timeout);
                            cleanup();
                            reject(new Error('Unable to receive response from Google Apps Script. Please verify your deployment URL and settings.'));
                        }
                    }
                }
            }, 1000); // Wait 1 second for response to render
        };
        
        // Handle iframe error
        iframe.onerror = function(e) {
            console.error('[IFRAME] Error event:', e);
            if (!responseReceived) {
                responseReceived = true;
                clearTimeout(timeout);
                cleanup();
                reject(new Error('Failed to load Google Apps Script. Please check your API_URL in CONFIG.'));
            }
        };
        
        // Submit form after a short delay to ensure iframe is ready
        setTimeout(() => {
            console.log('[IFRAME] Submitting form to:', form.action);
            form.submit();
            
            // Safety check - if no load event after 5 seconds, something is wrong
            setTimeout(() => {
                if (!loadEventFired && !responseReceived) {
                    console.error('[IFRAME] No load event after 5 seconds');
                    responseReceived = true;
                    clearTimeout(timeout);
                    cleanup();
                    reject(new Error('Form submission failed. Please check if your Google Apps Script URL is correct.'));
                }
            }, 5000);
        }, 100);
    });
}

// ==========================================
// INITIALIZATION
// ==========================================
async function initializeApp() {
    applyTheme(Store.theme);
    applyMode(Store.mode);
    setSignupType('create');
    updateThemeUI();
    
    // Check for URL issues
    if (!CONFIG.API_URL || CONFIG.API_URL.includes('YOUR_SCRIPT_ID')) {
        showToast('Please configure your API_URL in CONFIG', 'error', 10000);
        document.getElementById('loading-screen').classList.add('hidden');
        showAuth();
        return;
    }
    
    if (Store.token && Store.user) {
        try {
            const result = await apiCall('validateToken', {});
            if (result.success && result.user) {
                Store.user = result.user;
                await loadAllData();
                showMainApp();
            } else {
                throw new Error('Invalid token');
            }
        } catch (error) {
            console.error('Auth validation error:', error);
            localStorage.removeItem('sb_token');
            localStorage.removeItem('sb_user');
            Store.token = null;
            Store.user = null;
            showAuth();
            showToast('Session expired. Please login again.', 'warning');
        }
    } else {
        showAuth();
    }
    
    setupEventListeners();
    
    setTimeout(() => {
        document.getElementById('loading-screen').classList.add('hidden');
    }, 500);
}

function showAuth() {
    document.getElementById('auth-view').classList.remove('hidden');
    document.getElementById('main-view').classList.add('hidden');
}

function showMainApp() {
    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('main-view').classList.remove('hidden');
    updateUserUI();
    navigate('dashboard');
}

function updateUserUI() {
    if (!Store.user) return;
    
    const initial = Store.user.name ? Store.user.name[0].toUpperCase() : 'U';
    document.getElementById('header-avatar').textContent = initial;
    document.getElementById('sidebar-avatar').textContent = initial;
    document.getElementById('sidebar-name').textContent = escapeHtml(Store.user.name);
    document.getElementById('sidebar-email').textContent = escapeHtml(Store.user.email);
    document.getElementById('user-role-display').textContent = Store.user.role || 'User';

    const brandName = document.getElementById('brand-name');
    if (brandName) {
        brandName.textContent = Store.user.businessName || 'Business';
    }
    const brandMini = document.getElementById('brand-mini-text');
    if (brandMini) {
        brandMini.textContent = Store.user.businessName || 'Business';
    }
    const businessName = document.getElementById('business-name-display');
    if (businessName) {
        businessName.textContent = Store.user.businessName || '-';
    }
    const businessCode = document.getElementById('business-code-display');
    if (businessCode) {
        businessCode.textContent = Store.user.businessCode || '-';
    }
    
    const adminMenu = document.getElementById('admin-menu');
    if (adminMenu) {
        if (Store.user.role === 'Owner' || Store.user.role === 'Manager') {
            adminMenu.classList.remove('hidden');
        } else {
            adminMenu.classList.add('hidden');
        }
    }
}

function setupEventListeners() {
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    window.addEventListener('offline', () => {
        showToast('You are offline. Changes will sync when connection is restored.', 'warning', 5000);
    });

    window.addEventListener('online', () => {
        showToast('Back online', 'success');
        loadAllData();
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (Store.currentPage === 'dashboard') {
                renderChart();
            }
        }, 250);
    });
}

// ==========================================
// SIGNUP & THEME UI HELPERS
// ==========================================
let signupType = 'create';

function setSignupType(type) {
    signupType = type === 'join' ? 'join' : 'create';
    document.querySelectorAll('[data-signup-type]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.signupType === signupType);
    });
    const nameGroup = document.getElementById('business-name-group');
    const codeGroup = document.getElementById('business-code-group');
    const nameInput = document.getElementById('signup-business-name');
    const codeInput = document.getElementById('signup-business-code');
    if (nameGroup && codeGroup) {
        nameGroup.classList.toggle('hidden', signupType !== 'create');
        codeGroup.classList.toggle('hidden', signupType !== 'join');
    }
    if (nameInput) nameInput.required = signupType === 'create';
    if (codeInput) codeInput.required = signupType === 'join';
}

function getSignupType() {
    return signupType;
}

function updateThemeUI() {
    document.querySelectorAll('[data-theme-option]').forEach(card => {
        card.classList.toggle('active', card.dataset.themeOption === Store.theme);
    });
}

function copyBusinessCode() {
    const code = Store.user?.businessCode;
    if (!code) {
        showToast('No business code available', 'warning');
        return;
    }
    navigator.clipboard?.writeText(code).then(() => {
        showToast('Business code copied', 'success');
    }).catch(() => {
        showToast('Copy failed. Please copy manually.', 'error');
    });
}

// ==========================================
// AUTHENTICATION
// ==========================================
async function handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-login');
    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Signing in...';
    
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    
    try {
        const result = await apiCall('login', { email, password });
        
        Store.token = result.token;
        Store.user = result.user;
        localStorage.setItem('sb_token', result.token);
        localStorage.setItem('sb_user', JSON.stringify(result.user));
        if (result.expiresAt) {
            localStorage.setItem('sb_token_expiry', result.expiresAt);
        }
        
        await loadAllData();
        showMainApp();
        showToast('Welcome back!', 'success');
        
    } catch (error) {
        document.getElementById('login-error').textContent = error.message;
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalContent;
    }
}

// ==========================================
// FIXED SIGNUP FUNCTION - Replace in your index.html
// Find the handleSignup function (around line 2124) and replace it with this
// ==========================================

async function handleSignup(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-signup');
    const originalContent = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Creating...';
    
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    const accountType = getSignupType();
    const businessName = document.getElementById('signup-business-name')?.value.trim();
    const businessCode = document.getElementById('signup-business-code')?.value.trim();
    
    try {
        if (accountType === 'create' && !businessName) throw new Error('Business name is required');
        if (accountType === 'join' && !businessCode) throw new Error('Business code is required');

        const result = await apiCall('signup', { 
            name, 
            email, 
            password,
            accountType,
            businessName,
            businessCode
        });
        
        // Check if user needs approval (second user onwards)
        if (result.pendingApproval) {
            // Account created but needs approval
            showToast('Account created! Waiting for owner approval to login.', 'info', 5000);
            document.getElementById('signup-error').textContent = '';
            
            // Clear form
            document.getElementById('signup-name').value = '';
            document.getElementById('signup-email').value = '';
            document.getElementById('signup-password').value = '';
            
            // Switch to login tab
            setTimeout(() => {
                switchAuthTab('login');
            }, 2000);
        } else {
            // First user - auto-approved and logged in
            Store.token = result.token;
            Store.user = result.user;
            localStorage.setItem('sb_token', result.token);
            localStorage.setItem('sb_user', JSON.stringify(result.user));
            
            await loadAllData();
            showMainApp();
            if (result.user?.businessCode) {
                showToast('Account created! Your business code is ' + result.user.businessCode, 'success', 6000);
            } else {
                showToast('Account created successfully! Welcome, ' + result.user.name + '!', 'success');
            }
        }
        
    } catch (error) {
        document.getElementById('signup-error').textContent = error.message;
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalContent;
    }
}

function logout() {
    apiCall('logout', {}).catch(() => {});
    localStorage.removeItem('sb_token');
    localStorage.removeItem('sb_user');
    localStorage.removeItem('sb_token_expiry');
    Store.token = null;
    Store.user = null;
    location.href = location.href;
}

function switchAuthTab(tab) {
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    document.querySelectorAll('.auth-tab').forEach((t, index) => {
        const isActive = (tab === 'login' && index === 0) || (tab === 'signup' && index === 1);
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', isActive);
    });
    
    if (tab === 'login') {
        document.getElementById('login-form').classList.add('active');
    } else {
        document.getElementById('signup-form').classList.add('active');
    }
    
    document.getElementById('login-error').textContent = '';
    document.getElementById('signup-error').textContent = '';
}

function togglePassword(id) {
    const input = document.getElementById(id);
    const btn = input.parentElement.querySelector('.toggle-password');
    const icon = btn.querySelector('.material-icons-round');
    
    if (input.type === 'password') {
        input.type = 'text';
        icon.textContent = 'visibility';
    } else {
        input.type = 'password';
        icon.textContent = 'visibility_off';
    }
}

// ==========================================
// THEME & UI
// ==========================================
function applyTheme(theme) {
    const selected = THEMES.includes(theme) ? theme : 'ocean';
    document.body.setAttribute('data-theme', selected);
    Store.theme = selected;
    localStorage.setItem('sb_theme', selected);
    updateThemeUI();
}

function applyMode(mode) {
    if (mode === 'auto') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.body.setAttribute('data-mode', prefersDark ? 'dark' : 'light');
    } else {
        document.body.setAttribute('data-mode', mode);
    }
    Store.mode = mode;
    localStorage.setItem('sb_mode', mode);
    
    const icon = document.getElementById('mode-icon');
    if (icon) {
        const isDark = document.body.getAttribute('data-mode') === 'dark';
        icon.textContent = isDark ? 'light_mode' : 'dark_mode';
    }
}

function toggleDarkMode() {
    const current = document.body.getAttribute('data-mode');
    const newMode = current === 'dark' ? 'light' : 'dark';
    applyMode(newMode);
    showToast(`Switched to ${newMode} mode`, 'success');
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

function toggleUserMenu() {
    const dropdown = document.getElementById('user-dropdown');
    const isHidden = dropdown.classList.contains('hidden');
    
    document.querySelectorAll('.user-dropdown').forEach(d => d.classList.add('hidden'));
    
    if (isHidden) {
        dropdown.classList.remove('hidden');
        setTimeout(() => {
            document.addEventListener('click', function close(e) {
                if (!e.target.closest('.user-menu')) {
                    dropdown.classList.add('hidden');
                    document.removeEventListener('click', close);
                }
            });
        }, 0);
    }
}

function showToast(message, type = 'success', duration = 3000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icons = {
        success: 'check_circle',
        error: 'error',
        warning: 'warning',
        info: 'info'
    };
    
    toast.innerHTML = `
        <span class="material-icons-round">${icons[type] || 'info'}</span>
        <span>${escapeHtml(message)}</span>
    `;
    
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// ==========================================
// NAVIGATION & DATA LOADING
// ==========================================
function navigate(page) {
    Store.currentPage = page;
    
    document.querySelectorAll('.nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.page === page);
    });
    
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(`page-${page}`);
    if (target) target.classList.add('active');
    
    document.getElementById('sidebar').classList.remove('open');
    
    loadPageData(page);
}

async function loadPageData(page) {
    if (Store.isLoading) return;
    
    try {
        Store.isLoading = true;
        switch(page) {
            case 'dashboard':
                await loadDashboard();
                break;
            case 'sales':
                await loadSales();
                break;
            case 'inventory':
                await loadInventory();
                break;
            case 'leads':
                await loadLeads();
                break;
            case 'expenses':
                await loadExpenses();
                break;
            case 'users':
                await loadUsers();
                break;
            case 'pnl':
                await loadPnL();
                break;
        }
    } catch (error) {
        console.error('Page load error:', error);
        showToast(error.message, 'error');
    } finally {
        Store.isLoading = false;
    }
}

async function loadAllData() {
    try {
        const result = await apiCall('loadAllData', {});
        const payload = (result && result.data && typeof result.data === 'object') ? result.data : result;
        if (payload && (payload.sales || payload.products || payload.leads || payload.expenses || payload.users)) {
            Store.data = {
                sales: Array.isArray(payload.sales) ? payload.sales : [],
                products: Array.isArray(payload.products) ? payload.products : [],
                leads: Array.isArray(payload.leads) ? payload.leads : [],
                expenses: Array.isArray(payload.expenses) ? payload.expenses : [],
                users: Array.isArray(payload.users) ? payload.users : (Store.data.users || [])
            };
        } else {
            throw new Error('Invalid data received');
        }
    } catch (error) {
        showToast('Failed to load data: ' + error.message, 'error');
        throw error;
    }
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const div = document.createElement('div');
    div.textContent = String(text);
    return div.innerHTML;
}

function formatCurrency(amount) {
    return CONFIG.CURRENCY + (parseFloat(amount) || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function getTodayDate() {
    return new Date().toISOString().split('T')[0];
}

// ==========================================
// DASHBOARD
// ==========================================
async function loadDashboard() {
    updateMetrics();
    renderChart();
    updateProductDatalist();
    renderRecentActivity();
}

function updateMetrics() {
    const revenue = Store.data.sales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    const expenses = Store.data.expenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    const profit = revenue - expenses;
    const pending = Store.data.sales
        .filter(s => s.status === 'Pending' || s.status === 'Partial')
        .reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    
    document.getElementById('metric-revenue').textContent = formatCurrency(revenue);
    document.getElementById('metric-profit').textContent = formatCurrency(profit);
    document.getElementById('metric-pending').textContent = formatCurrency(pending);
    document.getElementById('metric-sales').textContent = Store.data.sales.length;
}

function renderChart() {
    const canvas = document.getElementById('mainChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const parent = canvas.parentElement;
    
    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();
    
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);
    
    const days = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        days.push({
            date: d.toISOString().split('T')[0],
            label: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]
        });
    }
    
    const data = days.map(d => {
        return Store.data.sales
            .filter(s => s.date === d.date)
            .reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    });
    
    if (data.every(v => v === 0)) {
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-secondary');
        ctx.textAlign = 'center';
        ctx.font = '14px Inter';
        ctx.fillText('No sales data for the last 7 days', rect.width / 2, rect.height / 2);
        return;
    }
    
    // ... rest of chart rendering (keep existing code)
    const max = Math.max(...data, 1);
    const padding = 40;
    const chartWidth = rect.width - padding * 2;
    const chartHeight = rect.height - padding * 2;
    const stepX = chartWidth / (data.length - 1);
    
    const primaryColor = getComputedStyle(document.body).getPropertyValue('--primary').trim();
    
    ctx.beginPath();
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 3;
    data.forEach((val, i) => {
        const x = padding + i * stepX;
        const y = padding + chartHeight - (val / max) * chartHeight;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();
    
    const gradient = ctx.createLinearGradient(0, padding, 0, rect.height - padding);
    gradient.addColorStop(0, primaryColor + '40');
    gradient.addColorStop(1, primaryColor + '00');
    ctx.lineTo(padding + (data.length - 1) * stepX, rect.height - padding);
    ctx.lineTo(padding, rect.height - padding);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    data.forEach((val, i) => {
        const x = padding + i * stepX;
        const y = padding + chartHeight - (val / max) * chartHeight;
        ctx.beginPath();
        ctx.fillStyle = '#fff';
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = primaryColor;
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
    });
}

function updateProductDatalist() {
    const datalist = document.getElementById('product-list');
    datalist.innerHTML = Store.data.products.map(p => 
        `<option value="${escapeHtml(p.name)}">`
    ).join('');
}

function renderRecentActivity() {
    const container = document.getElementById('recent-activity');
    if (!container) return;
    
    const recent = Store.data.sales.slice(-5).reverse();
    
    if (recent.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="material-icons-round">inbox</span>
                <p>No recent activity</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = recent.map(sale => `
        <div class="activity-item">
            <div class="activity-icon">
                <span class="material-icons-round">receipt</span>
            </div>
            <div class="activity-content">
                <div class="activity-title">${escapeHtml(sale.customer)}</div>
                <div class="activity-meta">${escapeHtml(sale.product)} • ${sale.date}</div>
            </div>
            <div style="text-align: right;">
                <div style="font-weight: 700;">${formatCurrency(sale.total)}</div>
                <span class="status-badge status-${(sale.status || 'pending').toLowerCase()}">${sale.status || 'Pending'}</span>
            </div>
        </div>
    `).join('');
}

// ==========================================
// SALES
// ==========================================
async function loadSales() {
    await renderSalesList();
}

async function renderSalesList() {
    const container = document.getElementById('sales-list');
    const filter = document.getElementById('sale-filter')?.value || 'all';
    const search = document.getElementById('sale-search')?.value.toLowerCase() || '';
    
    let filtered = Store.data.sales.filter(s => {
        const matchFilter = filter === 'all' || s.status === filter;
        const matchSearch = (s.customer || '').toLowerCase().includes(search) || 
                           (s.product || '').toLowerCase().includes(search);
        return matchFilter && matchSearch;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
    
    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 48px;">
                <span class="material-icons-round" style="font-size: 48px; opacity: 0.5;">receipt_long</span>
                <p>No sales found</p>
                <button class="btn btn-outline" onclick="openModal('sale')" style="margin-top: 16px;">Create Sale</button>
            </div>
        `;
        return;
    }
    
    const html = filtered.map(sale => `
        <div class="list-item">
            <div>
                <div style="font-weight: 600;">${escapeHtml(sale.customer)}</div>
                <div style="font-size: 13px; color: var(--text-secondary);">${escapeHtml(sale.product)}</div>
            </div>
            <div style="color: var(--text-secondary); font-size: 14px;">${sale.date}</div>
            <div style="font-weight: 600;">${formatCurrency(sale.total)}</div>
            <div>
                <span class="status-badge status-${(sale.status || 'pending').toLowerCase()}">${sale.status || 'Pending'}</span>
            </div>
        </div>
    `).join('');
    
    container.innerHTML = `
        <div class="list-header">
            <span>Customer</span>
            <span>Date</span>
            <span>Amount</span>
            <span>Status</span>
        </div>
        ${html}
    `;
}

function calculateSaleTotal() {
    const qty = parseFloat(document.getElementById('sale-qty').value) || 0;
    const price = parseFloat(document.getElementById('sale-price').value) || 0;
    document.getElementById('sale-total-display').textContent = formatCurrency(qty * price);
}

async function submitSale() {
    const btn = document.getElementById('btn-submit-sale');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Saving...';
    
    try {
        const sale = {
            customer: document.getElementById('sale-customer-name').value.trim(),
            phone: document.getElementById('sale-phone').value.trim(),
            product: document.getElementById('sale-product').value.trim(),
            quantity: parseFloat(document.getElementById('sale-qty').value) || 0,
            price: parseFloat(document.getElementById('sale-price').value) || 0,
            status: document.getElementById('sale-status').value,
            notes: document.getElementById('sale-notes').value.trim(),
            date: getTodayDate()
        };
        
        if (!sale.customer || !sale.product) throw new Error('Customer and product are required');
        if (sale.quantity <= 0 || sale.price <= 0) throw new Error('Quantity and price must be greater than 0');
        
        sale.total = sale.quantity * sale.price;
        
        const result = await apiCall('saveSale', sale);
        
        if (result.success) {
            sale.id = result.id;
            Store.data.sales.unshift(sale);
            
            const prodResult = await apiCall('getProducts', {});
            if (Array.isArray(prodResult.products)) {
                Store.data.products = prodResult.products;
            }
            
            showToast('Sale created successfully!', 'success');
            closeModal();
            document.getElementById('sale-form').reset();
            document.getElementById('sale-total-display').textContent = '?0.00';
            
            if (Store.currentPage === 'sales') await renderSalesList();
            if (Store.currentPage === 'dashboard') {
                updateMetrics();
                renderChart();
                updateProductDatalist();
                renderRecentActivity();
            }
        }
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// ==========================================
// INVENTORY
// ==========================================
async function loadInventory() {
    await renderInventory();
}

async function renderInventory() {
    const container = document.getElementById('inventory-list');
    const filter = document.getElementById('inv-filter')?.value || 'all';
    const search = document.getElementById('inv-search')?.value.toLowerCase() || '';
    
    let filtered = Store.data.products.filter(p => {
        const stock = parseFloat(p.stock) || 0;
        const reorder = parseFloat(p.reorder) || 5;
        
        let matchFilter = true;
        if (filter === 'low') matchFilter = stock <= reorder && stock > 0;
        if (filter === 'out') matchFilter = stock === 0;
        
        const matchSearch = (p.name || '').toLowerCase().includes(search) ||
                           (p.sku || '').toLowerCase().includes(search);
        return matchFilter && matchSearch;
    });
    
    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1; padding: 48px;">
                <span class="material-icons-round" style="font-size: 48px; opacity: 0.5;">inventory_2</span>
                <p>No products found</p>
                <button class="btn btn-outline" onclick="openModal('product')" style="margin-top: 16px;">Add Product</button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = filtered.map(p => {
        const stock = parseFloat(p.stock) || 0;
        const reorder = parseFloat(p.reorder) || 5;
        let statusClass = '';
        if (stock === 0) statusClass = 'out-stock';
        else if (stock <= reorder) statusClass = 'low-stock';
        
        return `
            <div class="product-card ${statusClass}">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 12px;">
                    <div>
                        <div style="font-weight: 600; font-size: 16px;">${escapeHtml(p.name)}</div>
                        <div style="font-size: 12px; color: var(--text-muted);">${escapeHtml(p.sku || 'No Code')} • ${p.category}</div>
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-size: 12px; color: var(--text-secondary);">Stock</div>
                        <div style="font-weight: 600; ${stock === 0 ? 'color: var(--accent)' : stock <= reorder ? 'color: var(--warning)' : ''}">${stock} units</div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 12px; color: var(--text-secondary);">Price</div>
                        <div style="font-weight: 600;">${formatCurrency(p.price)}</div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function submitProduct() {
    const btn = document.getElementById('btn-submit-product');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Saving...';
    
    try {
        const product = {
            name: document.getElementById('prod-name').value.trim(),
            sku: document.getElementById('prod-sku').value.trim(),
            category: document.getElementById('prod-category').value,
            price: parseFloat(document.getElementById('prod-price').value) || 0,
            stock: parseFloat(document.getElementById('prod-stock').value) || 0,
            reorder: parseFloat(document.getElementById('prod-reorder').value) || 5,
            costPrice: parseFloat(document.getElementById('prod-cost').value) || 0
        };
        
        if (!product.name) throw new Error('Product name is required');
        if (product.price < 0) throw new Error('Price cannot be negative');
        
        const result = await apiCall('saveProduct', product);
        
        if (result.success) {
            product.id = result.id;
            product.status = product.stock === 0 ? 'out-of-stock' : 
                            product.stock <= product.reorder ? 'low-stock' : 'active';
            Store.data.products.push(product);
            
            showToast('Product added successfully!', 'success');
            closeModal();
            document.getElementById('product-form').reset();
            document.getElementById('prod-reorder').value = '5';
            
            await renderInventory();
            updateProductDatalist();
        }
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// ==========================================
// LEADS
// ==========================================
async function loadLeads() {
    await renderLeads();
}

function filterLeads(status) {
    Store.currentLeadFilter = status;
    
    document.querySelectorAll('.pipeline-tabs .tab').forEach(tab => {
        const isActive = (status === 'all' && tab.textContent === 'All') || tab.textContent === status;
        tab.classList.toggle('active', isActive);
    });
    
    renderLeads();
}

async function renderLeads() {
    const container = document.getElementById('leads-list');
    const filter = Store.currentLeadFilter || 'all';
    
    let filtered = filter === 'all' 
        ? Store.data.leads 
        : Store.data.leads.filter(l => l.status === filter);
    
    filtered = filtered.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    
    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1; padding: 48px;">
                <span class="material-icons-round" style="font-size: 48px; opacity: 0.5;">group</span>
                <p>No enquiries found</p>
                <button class="btn btn-outline" onclick="openModal('lead')" style="margin-top: 16px;">Add Enquiry</button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = filtered.map(lead => `
        <div class="lead-card status-${lead.status}">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span style="font-size: 18px; font-weight: 700; color: var(--primary);">${formatCurrency(lead.value || 0)}</span>
                <span style="font-size: 11px; padding: 4px 12px; background: var(--primary-light); color: var(--primary); border-radius: 20px; font-weight: 600;">${lead.status}</span>
            </div>
            <div style="font-weight: 600; margin-bottom: 4px;">${escapeHtml(lead.name)}</div>
            <div style="font-size: 13px; color: var(--text-secondary); margin-bottom: 12px;">
                ${escapeHtml(lead.company || 'No company')} • ${escapeHtml(lead.phone)}
            </div>
            ${lead.status !== 'Won' && lead.status !== 'Lost' && (Store.user.role === 'Owner' || Store.user.role === 'Manager' || Store.user.role === 'Sales') ? `
                <div style="display: flex; gap: 8px;">
                    ${lead.status === 'New' ? `<button class="btn btn-sm btn-outline" onclick="updateLeadStatus('${lead.id}', 'Contacted')">Mark Contacted</button>` : ''}
                    <button class="btn btn-sm btn-primary" onclick="updateLeadStatus('${lead.id}', 'Won')">Mark Won</button>
                    <button class="btn btn-sm btn-outline" onclick="updateLeadStatus('${lead.id}', 'Lost')" style="color: var(--accent); border-color: var(--accent);">Lost</button>
                </div>
            ` : ''}
        </div>
    `).join('');
}

async function submitLead() {
    const btn = document.getElementById('btn-submit-lead');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Saving...';
    
    try {
        const lead = {
            name: document.getElementById('lead-name').value.trim(),
            phone: document.getElementById('lead-phone').value.trim(),
            email: document.getElementById('lead-email').value.trim(),
            company: document.getElementById('lead-company').value.trim(),
            value: parseFloat(document.getElementById('lead-value').value) || 0,
            status: document.getElementById('lead-status').value,
            notes: document.getElementById('lead-notes').value.trim()
        };
        
        if (!lead.name) throw new Error('Name is required');
        if (!lead.phone) throw new Error('Phone is required');
        
        const result = await apiCall('saveLead', lead);
        
        if (result.success) {
            lead.id = result.id;
            lead.assignedTo = Store.user.id;
            Store.data.leads.unshift(lead);
            
            showToast('Enquiry added successfully!', 'success');
            closeModal();
            document.getElementById('lead-form').reset();
            await renderLeads();
        }
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function updateLeadStatus(id, status) {
    try {
        const result = await apiCall('updateLeadStatus', { leadId: id, status });
        if (result.success) {
            const lead = Store.data.leads.find(l => l.id === id);
            if (lead) {
                lead.status = status;
                showToast(`Enquiry marked as ${status}`, 'success');
                await renderLeads();
            }
        }
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ==========================================
// EXPENSES
// ==========================================
async function loadExpenses() {
    await renderExpenses();
}

async function renderExpenses() {
    const container = document.getElementById('expenses-list');
    
    if (Store.data.expenses.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 48px;">
                <span class="material-icons-round" style="font-size: 48px; opacity: 0.5;">receipt</span>
                <p>No expenses recorded</p>
                <button class="btn btn-outline" onclick="openModal('expense')" style="margin-top: 16px;">Add Expense</button>
            </div>
        `;
        return;
    }
    
    const sorted = Store.data.expenses.sort((a, b) => new Date(b.date) - new Date(a.date));
    
    container.innerHTML = sorted.map(exp => `
        <div class="list-item" style="grid-template-columns: 1fr auto auto auto; padding: 12px 24px;">
            <div style="display: flex; align-items: center; gap: 12px;">
                <div style="width: 40px; height: 40px; border-radius: 50%; background: rgba(239,68,68,0.1); color: var(--accent); display: flex; align-items: center; justify-content: center;">
                    <span class="material-icons-round">trending_down</span>
                </div>
                <div>
                    <div style="font-weight: 600;">${escapeHtml(exp.category)}</div>
                    <div style="font-size: 13px; color: var(--text-secondary);">${escapeHtml(exp.vendor || 'No vendor')}</div>
                </div>
            </div>
            <div style="color: var(--text-secondary); font-size: 14px;">${exp.date}</div>
            <div style="font-weight: 700; color: var(--accent);">-${formatCurrency(exp.amount)}</div>
            <button class="icon-btn" onclick="deleteExpense('${exp.id}')" style="color: var(--accent);">
                <span class="material-icons-round">delete</span>
            </button>
        </div>
    `).join('');
}

async function submitExpense() {
    const btn = document.getElementById('btn-submit-expense');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Saving...';
    
    try {
        const expense = {
            category: document.getElementById('exp-category').value,
            amount: parseFloat(document.getElementById('exp-amount').value) || 0,
            date: document.getElementById('exp-date').value || getTodayDate(),
            vendor: document.getElementById('exp-vendor').value.trim(),
            notes: document.getElementById('exp-notes').value.trim()
        };
        
        if (expense.amount <= 0) throw new Error('Amount must be greater than 0');
        
        const result = await apiCall('saveExpense', expense);
        
        if (result.success) {
            expense.id = result.id;
            Store.data.expenses.unshift(expense);
            
            showToast('Expense recorded!', 'success');
            closeModal();
            document.getElementById('expense-form').reset();
            document.getElementById('exp-date').value = getTodayDate();
            
            if (Store.currentPage === 'expenses') await renderExpenses();
            if (Store.currentPage === 'dashboard') updateMetrics();
            if (Store.currentPage === 'pnl') await loadPnL();
        }
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function deleteExpense(id) {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    
    try {
        const result = await apiCall('deleteExpense', { id });
        if (result.success) {
            Store.data.expenses = Store.data.expenses.filter(e => e.id !== id);
            showToast('Expense deleted', 'success');
            await renderExpenses();
            if (Store.currentPage === 'pnl') await loadPnL();
        }
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ==========================================
// USERS
// ==========================================
async function loadUsers() {
    const result = await apiCall('getUsers', {});
    if (Array.isArray(result.users)) {
        Store.data.users = result.users;
    }
    await renderUsers();
}

async function renderUsers() {
    const container = document.getElementById('users-list');
    const otherUsers = Store.data.users.filter(u => u.id !== Store.user?.id);
    
    if (otherUsers.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 48px;">
                <span class="material-icons-round" style="font-size: 48px; opacity: 0.5;">people</span>
                <p>No additional users</p>
                <button class="btn btn-outline" onclick="openModal('user')" style="margin-top: 16px;">Add User</button>
            </div>
        `;
        return;
    }
    
    container.innerHTML = otherUsers.map(u => {
        const isPending = !u.approvedBy;
        const canApprove = Store.user.role === 'Owner';
        const statusLabel = isPending ? 'Pending Approval' : (u.active === 'Yes' ? 'Active' : 'Inactive');
        const statusStyle = isPending
            ? 'background: rgba(245,158,11,0.15); color: #f59e0b;'
            : (u.active === 'Yes'
                ? 'background: rgba(16,185,129,0.1); color: #10b981;'
                : 'background: rgba(239,68,68,0.1); color: #ef4444;');

        return `
            <div class="list-item" style="grid-template-columns: auto 1fr auto auto;">
                <div class="user-avatar" style="width: 40px; height: 40px; background: var(--secondary);">${u.name ? u.name[0].toUpperCase() : 'U'}</div>
                <div>
                    <div style="font-weight: 600;">${escapeHtml(u.name)}</div>
                    <div style="font-size: 13px; color: var(--text-secondary);">${escapeHtml(u.email)} • ${u.role}</div>
                </div>
                <span class="status-badge" style="${statusStyle}">${statusLabel}</span>
                <div style="display: flex; gap: 8px; justify-content: flex-end;">
                    ${isPending && canApprove ? `<button class="btn btn-sm btn-outline" onclick="approveUser('${u.id}', '${u.role || 'Viewer'}')">Approve</button>` : ''}
                    <button class="icon-btn" onclick="deleteUser('${u.id}')" style="color: var(--accent);">
                        <span class="material-icons-round">delete</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function approveUser(userId, role) {
    try {
        const result = await apiCall('approveUser', { userId, role });
        if (result.success) {
            showToast('User approved', 'success');
            await loadUsers();
        }
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function submitUser() {
    if (Store.user.role !== 'Owner' && Store.user.role !== 'Manager') {
        showToast('Access denied', 'error');
        closeModal();
        return;
    }
    
    const btn = document.getElementById('btn-submit-user');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<div class="btn-loader"></div> Creating...';
    
    try {
        const user = {
            name: document.getElementById('user-name').value.trim(),
            email: document.getElementById('user-email').value.trim(),
            password: document.getElementById('user-password').value,
            role: document.getElementById('user-role').value
        };
        
        if (!user.name || !user.email || !user.password) throw new Error('All fields are required');
        if (user.password.length < 6) throw new Error('Password must be at least 6 characters');
        if (user.role === 'Owner' && Store.user.role !== 'Owner') throw new Error('Only Owners can create other Owners');
        
        const result = await apiCall('saveUser', user);
        
        if (result.success) {
            user.id = result.id;
            user.active = 'Yes';
            user.approvedBy = Store.user.id;
            Store.data.users.push(user);
            
            showToast('User created successfully!', 'success');
            closeModal();
            document.getElementById('user-form').reset();
            await renderUsers();
        }
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

async function deleteUser(userId) {
    if (!confirm('Are you sure you want to delete this user?')) return;
    if (userId === Store.user.id) {
        showToast('Cannot delete yourself', 'error');
        return;
    }
    
    try {
        const result = await apiCall('deleteUser', { userId });
        if (result.success) {
            Store.data.users = Store.data.users.filter(u => u.id !== userId);
            showToast('User deleted', 'success');
            await renderUsers();
        }
    } catch (error) {
        showToast(error.message, 'error');
    }
}

// ==========================================
// P&L REPORT
// ==========================================
async function loadPnL() {
    try {
        const result = await apiCall('getDashboardStats', {});
        if (result.stats) {
            document.getElementById('pnl-revenue').textContent = formatCurrency(result.stats.totalRevenue);
            document.getElementById('pnl-expenses').textContent = formatCurrency(result.stats.totalExpenses);
            document.getElementById('pnl-profit').textContent = formatCurrency(result.stats.netProfit);
            document.getElementById('pnl-margin').textContent = result.stats.profitMargin + '%';
        }
    } catch (error) {
        showToast('Failed to load Profit & Loss data', 'error');
    }
}

// ==========================================
// MODALS
// ==========================================
function openModal(type) {
    closeModal();
    
    const modal = document.getElementById(`modal-${type}`);
    const overlay = document.getElementById('modal-overlay');
    
    if (modal && overlay) {
        modal.classList.remove('hidden');
        overlay.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        
        const forms = {
            'sale': 'sale-form',
            'product': 'product-form',
            'lead': 'lead-form',
            'expense': 'expense-form',
            'user': 'user-form'
        };
        
        if (forms[type]) {
            const form = document.getElementById(forms[type]);
            if (form) {
                form.reset();
                if (type === 'sale') {
                    document.getElementById('sale-total-display').textContent = '?0.00';
                    document.getElementById('sale-qty').value = '1';
                    document.getElementById('sale-status').value = 'Paid';
                } else if (type === 'expense') {
                    document.getElementById('exp-date').value = getTodayDate();
                } else if (type === 'product') {
                    document.getElementById('prod-reorder').value = '5';
                }
            }
        }
        
        setTimeout(() => {
            const firstInput = modal.querySelector('input:not([type="hidden"])');
            if (firstInput) firstInput.focus();
        }, 100);
    }
}

function closeModal() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    document.getElementById('modal-overlay').classList.add('hidden');
    document.body.style.overflow = '';
}

function filterSales() {
    renderSalesList();
}

// Debounce utilities
const debounce = (func, wait) => {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
};

const debouncedFilterSales = debounce(filterSales, 300);
const debouncedFilterInventory = debounce(() => renderInventory(), 300);

// ==========================================
// START APP
// ==========================================
document.addEventListener('DOMContentLoaded', initializeApp);
