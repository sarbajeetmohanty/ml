// ============================================
// SARBAJEET SAAS - FULLY FIXED BACKEND
// Version: 4.0 - All Bugs Fixed + Owner Approval System
// ============================================

const CONFIG = {
  SHEET_ID: '1nDEiQvYwG6PwF4bSkfI0U5VI6LcChe5gO7HgROM2OWw', // REPLACE WITH YOUR SHEET ID
  VERSION: '4.0.0',
  TOKEN_EXPIRY_HOURS: 24,
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_DURATION_MINUTES: 30,
  
  TABS: {
    SALES: 'Sales',
    PRODUCTS: 'Products',
    LEADS: 'Leads',
    EXPENSES: 'Expenses',
    USERS: 'Users',
    BUSINESSES: 'Businesses',
    SETTINGS: 'Settings',
    TOKENS: 'Tokens',
    AUDIT: 'AuditLog'
  },
  
  COLUMNS: {
    SALES: ['ID', 'Date', 'Customer', 'Phone', 'Product', 'Quantity', 'Price', 'Total', 'Status', 'Notes', 'CreatedBy', 'Timestamp', 'BusinessId'],
    PRODUCTS: ['ID', 'Name', 'SKU', 'Category', 'Price', 'Stock', 'Reorder', 'Status', 'CostPrice', 'Timestamp', 'BusinessId'],
    LEADS: ['ID', 'Name', 'Phone', 'Email', 'Company', 'Value', 'Status', 'Notes', 'AssignedTo', 'Timestamp', 'BusinessId'],
    EXPENSES: ['ID', 'Date', 'Category', 'Amount', 'Vendor', 'Notes', 'ReceiptURL', 'Timestamp', 'BusinessId'],
    USERS: ['ID', 'Name', 'Email', 'PasswordHash', 'Role', 'Active', 'ApprovedBy', 'LastLogin', 'FailedAttempts', 'LockedUntil', 'Timestamp', 'BusinessId'],
    BUSINESSES: ['ID', 'Name', 'Code', 'OwnerId', 'Active', 'CreatedAt'],
    SETTINGS: ['Key', 'Value', 'UpdatedBy', 'Timestamp', 'BusinessId'],
    TOKENS: ['Token', 'UserID', 'ExpiresAt', 'CreatedAt', 'IPAddress', 'UserAgent'],
    AUDIT: ['Timestamp', 'Action', 'UserID', 'EntityType', 'EntityID', 'OldValue', 'NewValue', 'IP']
  }
};

// ============================================
// CORS HANDLERS
// ============================================

function doGet(e) {
  // Return API status for GET requests
  return ContentService
    .createTextOutput(JSON.stringify({
      success: true,
      message: 'Sarbajeet SaaS API is running',
      version: CONFIG.VERSION,
      timestamp: new Date().toISOString()
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doOptions(e) {
  return ContentService
    .createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json'
  };
  
  try {
    let request = {};
    
    if (e.postData && e.postData.contents && e.postData.contents.trim().startsWith('{')) {
      try {
        request = JSON.parse(e.postData.contents);
      } catch (parseError) {
        return jsonResponse(false, 'Invalid JSON payload', {}, headers);
      }
    } else {
      request = {
        action: e.parameter.action || '',
        token: e.parameter.token || '',
        data: {}
      };
      
      if (e.parameter.data) {
        try {
          request.data = JSON.parse(e.parameter.data);
        } catch (err) {
          request.data = e.parameter;
        }
      } else {
        request.data = {};
        for (let key in e.parameter) {
          if (key !== 'action' && key !== 'token') {
            request.data[key] = e.parameter[key];
          }
        }
      }
    }
    
    const action = request.action;
    const data = request.data || {};
    const token = request.token || extractTokenFromHeader(e);
    
    switch(action) {
      case 'login':
        return handleLogin(data, e, headers);
      case 'signup':
        return handleSignup(data, e, headers);
      case 'logout':
        return handleLogout(token, headers);
      case 'validateToken':
        return validateToken(token, headers);
      case 'loadAllData':
        return authenticateAndRun(token, () => loadAllData(headers, token), headers);
      case 'getSales':
        return authenticateAndRun(token, () => getSales(headers, token), headers);
      case 'saveSale':
        return authenticateAndRun(token, () => saveSale(data, token, e, headers), headers);
      case 'deleteSale':
        return authenticateAndRun(token, () => deleteSale(data.id, token, headers), headers);
      case 'getProducts':
        return authenticateAndRun(token, () => getProducts(headers, token), headers);
      case 'saveProduct':
        return authenticateAndRun(token, () => saveProduct(data, token, headers), headers);
      case 'updateProduct':
        return authenticateAndRun(token, () => updateProduct(data, token, headers), headers);
      case 'deleteProduct':
        return authenticateAndRun(token, () => deleteProduct(data.id, token, headers), headers);
      case 'updateProductStock':
        return authenticateAndRun(token, () => updateProductStock(data.productId, data.newStock, token, headers), headers);
      case 'getLeads':
        return authenticateAndRun(token, () => getLeads(headers, token), headers);
      case 'saveLead':
        return authenticateAndRun(token, () => saveLead(data, token, headers), headers);
      case 'deleteLead':
        return authenticateAndRun(token, () => deleteLead(data.id, token, headers), headers);
      case 'updateLeadStatus':
        return authenticateAndRun(token, () => updateLeadStatus(data.leadId, data.status, token, headers), headers);
      case 'getExpenses':
        return authenticateAndRun(token, () => getExpenses(headers, token), headers);
      case 'saveExpense':
        return authenticateAndRun(token, () => saveExpense(data, token, headers), headers);
      case 'deleteExpense':
        return authenticateAndRun(token, () => deleteExpense(data.id, token, headers), headers);
      case 'getUsers':
        return authenticateAndRun(token, () => getUsers(token, headers), headers);
      case 'saveUser':
        return authenticateAndRun(token, () => saveUser(data, token, headers), headers);
      case 'deleteUser':
        return authenticateAndRun(token, () => deleteUser(data.userId, token, headers), headers);
      case 'approveUser':
        return authenticateAndRun(token, () => approveUser(data, token, headers), headers);
      case 'getSettings':
        return authenticateAndRun(token, () => getSettings(headers, token), headers);
      case 'saveSettings':
        return authenticateAndRun(token, () => saveSettings(data, token, headers), headers);
      case 'getDashboardStats':
        return authenticateAndRun(token, () => getDashboardStats(headers, token), headers);
      case 'getMonthlySalesData':
        return authenticateAndRun(token, () => getMonthlySalesData(headers, token), headers);
      case 'createBackup':
        return authenticateAndRun(token, () => createBackup(token, headers), headers);
      default:
        return jsonResponse(false, 'Unknown action: ' + action, {}, headers);
    }
  } catch (error) {
    logError('doPost', error, e);
    return jsonResponse(false, 'Server error: ' + error.toString(), {}, headers);
  }
}

// ============================================
// AUTHENTICATION & SECURITY
// ============================================

function extractTokenFromHeader(e) {
  const authHeader = e.parameter.Authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return null;
}

function authenticateAndRun(token, callback, headers) {
  if (!token) {
    return jsonResponse(false, 'Authentication required', {}, headers);
  }
  
  const userData = getUserByToken(token);
  if (!userData) {
    return jsonResponse(false, 'Invalid or expired token', {}, headers);
  }
  
  if (new Date(userData.expiresAt) < new Date()) {
    invalidateToken(token);
    return jsonResponse(false, 'Token expired. Please login again.', {}, headers);
  }
  
  return callback();
}

function hashPassword(password) {
  const salt = Utilities.getUuid();
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password + salt + CONFIG.VERSION);
  return salt + ':' + Utilities.base64Encode(hash);
}

function verifyPassword(password, storedHash) {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const salt = parts[0];
  const hash = parts[1];
  const computed = Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, password + salt + CONFIG.VERSION)
  );
  return computed === hash;
}

function generateToken() {
  return Utilities.base64EncodeWebSafe(Utilities.getUuid() + Date.now());
}

// ============================================
// BUSINESS MANAGEMENT
// ============================================

function generateBusinessCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function getDefaultBusiness() {
  const sheet = getSheet(CONFIG.TABS.BUSINESSES, 'BUSINESSES');
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    const id = 'BIZ' + Date.now();
    const code = generateBusinessCode();
    sheet.appendRow([id, 'Main Business', code, 'SYSTEM', 'Yes', new Date()]);
    return { id, name: 'Main Business', code };
  }
  return { id: data[1][0], name: data[1][1], code: data[1][2] };
}

function getBusinessByCode(code) {
  const sheet = getSheet(CONFIG.TABS.BUSINESSES, 'BUSINESSES');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][2]).toUpperCase() === String(code).toUpperCase()) {
      return { id: data[i][0], name: data[i][1], code: data[i][2], ownerId: data[i][3], active: data[i][4] };
    }
  }
  return null;
}

function getBusinessById(id) {
  const sheet = getSheet(CONFIG.TABS.BUSINESSES, 'BUSINESSES');
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === id) {
      return { id: data[i][0], name: data[i][1], code: data[i][2], ownerId: data[i][3], active: data[i][4] };
    }
  }
  return null;
}

function createBusiness(name, ownerId) {
  const sheet = getSheet(CONFIG.TABS.BUSINESSES, 'BUSINESSES');
  let code = generateBusinessCode();
  let tries = 0;
  while (getBusinessByCode(code) && tries < 5) {
    code = generateBusinessCode();
    tries++;
  }
  const id = 'BIZ' + Date.now();
  sheet.appendRow([id, sanitizeInput(name), code, ownerId, 'Yes', new Date()]);
  return { id, name, code };
}

function getRowBusinessId(row, businessIndex, defaultBusinessId) {
  if (row.length > businessIndex && row[businessIndex]) {
    return row[businessIndex];
  }
  return defaultBusinessId;
}

function ensureUserBusinessId(sheet, rowIndex, businessId) {
  const col = CONFIG.COLUMNS.USERS.length;
  sheet.getRange(rowIndex, col).setValue(businessId);
}

function getBusinessIndexForSheet(sheetName) {
  switch (sheetName) {
    case CONFIG.TABS.SALES:
      return CONFIG.COLUMNS.SALES.length - 1;
    case CONFIG.TABS.PRODUCTS:
      return CONFIG.COLUMNS.PRODUCTS.length - 1;
    case CONFIG.TABS.LEADS:
      return CONFIG.COLUMNS.LEADS.length - 1;
    case CONFIG.TABS.EXPENSES:
      return CONFIG.COLUMNS.EXPENSES.length - 1;
    case CONFIG.TABS.USERS:
      return CONFIG.COLUMNS.USERS.length - 1;
    case CONFIG.TABS.SETTINGS:
      return CONFIG.COLUMNS.SETTINGS.length - 1;
    default:
      return -1;
  }
}

// ============================================
// USER AUTHENTICATION
// ============================================

function handleLogin(data, e, headers) {
  try {
    const email = (data.email || '').toLowerCase().trim();
    const password = data.password || '';
    
    if (!email || !password) {
      return jsonResponse(false, 'Email and password required', {}, headers);
    }
    
    const sheet = getSheet(CONFIG.TABS.USERS);
    const users = sheet.getDataRange().getValues();
    
    for (let i = 1; i < users.length; i++) {
      if (users[i][2].toLowerCase() === email) {
        const defaultBiz = getDefaultBusiness();
        const businessColIndex = CONFIG.COLUMNS.USERS.length - 1;
        const rowBusinessId = (users[i].length > businessColIndex && users[i][businessColIndex]) ? users[i][businessColIndex] : defaultBiz.id;
        if (users[i].length <= businessColIndex || !users[i][businessColIndex]) {
          ensureUserBusinessId(sheet, i + 1, rowBusinessId);
        }

        const user = {
          id: users[i][0],
          name: users[i][1],
          email: users[i][2],
          passwordHash: users[i][3],
          role: users[i][4],
          active: users[i][5],
          approvedBy: users[i][6],
          failedAttempts: users[i][8] || 0,
          lockedUntil: users[i][9] || '',
          businessId: rowBusinessId
        };
        
        // Check if account is active and approved
        if (user.active !== 'Yes') {
          return jsonResponse(false, 'Account is inactive. Please contact administrator.', {}, headers);
        }
        
        if (!user.approvedBy || user.approvedBy === '') {
          return jsonResponse(false, 'Account pending approval. Please wait for owner approval.', {}, headers);
        }
        
        // Check lockout
        if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
          return jsonResponse(false, 'Account temporarily locked. Try again later.', {}, headers);
        }
        
        // Verify password
        if (!verifyPassword(password, user.passwordHash)) {
          user.failedAttempts++;
          if (user.failedAttempts >= CONFIG.MAX_LOGIN_ATTEMPTS) {
            const lockoutUntil = new Date();
            lockoutUntil.setMinutes(lockoutUntil.getMinutes() + CONFIG.LOCKOUT_DURATION_MINUTES);
            sheet.getRange(i + 1, 9).setValue(0);
            sheet.getRange(i + 1, 10).setValue(lockoutUntil);
            return jsonResponse(false, 'Too many failed attempts. Account locked for ' + CONFIG.LOCKOUT_DURATION_MINUTES + ' minutes.', {}, headers);
          }
          sheet.getRange(i + 1, 9).setValue(user.failedAttempts);
          return jsonResponse(false, 'Invalid credentials', {}, headers);
        }
        
        // Reset failed attempts and update last login
        sheet.getRange(i + 1, 8).setValue(new Date());
        sheet.getRange(i + 1, 9).setValue(0);
        sheet.getRange(i + 1, 10).setValue('');
        
        // Create token
        const token = generateToken();
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + CONFIG.TOKEN_EXPIRY_HOURS);
        
        const tokenSheet = getSheet(CONFIG.TABS.TOKENS);
        tokenSheet.appendRow([
          token,
          user.id,
          expiresAt,
          new Date(),
          e.parameter.ip || 'unknown',
          e.parameter.userAgent || 'unknown'
        ]);
        
        logAudit('LOGIN', user.id, 'User', user.id, {}, {}, e.parameter.ip);
        
        const biz = getBusinessById(user.businessId) || defaultBiz;
        return jsonResponse(true, 'Login successful', {
          token: token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            businessId: user.businessId,
            businessName: biz.name,
            businessCode: biz.code
          }
        }, headers);
      }
    }
    
    return jsonResponse(false, 'Invalid credentials', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function handleSignup(data, e, headers) {
  try {
    const email = (data.email || '').toLowerCase().trim();
    const password = data.password || '';
    const name = sanitizeInput(data.name || '');
    const accountType = (data.accountType || '').toLowerCase();
    const businessName = sanitizeInput(data.businessName || '');
    const businessCode = (data.businessCode || '').toUpperCase().trim();
    
    if (!name || !email || !password) {
      return jsonResponse(false, 'All fields are required', {}, headers);
    }
    
    if (password.length < 6) {
      return jsonResponse(false, 'Password must be at least 6 characters', {}, headers);
    }
    
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(false, 'Invalid email format', {}, headers);
    }
    
    const sheet = getSheet(CONFIG.TABS.USERS);
    const users = sheet.getDataRange().getValues();
    
    // Check if email already exists
    for (let i = 1; i < users.length; i++) {
      if (users[i][2].toLowerCase() === email) {
        return jsonResponse(false, 'Email already registered', {}, headers);
      }
    }
    
    const id = 'USR' + Date.now();
    let businessId = '';
    let role = 'Viewer';
    let approvedBy = '';
    let businessMeta = null;

    if (accountType === 'join') {
      if (!businessCode) {
        return jsonResponse(false, 'Business code is required', {}, headers);
      }
      const biz = getBusinessByCode(businessCode);
      if (!biz) {
        return jsonResponse(false, 'Invalid business code', {}, headers);
      }
      businessId = biz.id;
      businessMeta = biz;
      role = 'Viewer';
      approvedBy = '';
    } else if (accountType === 'create') {
      if (!businessName) {
        return jsonResponse(false, 'Business name is required', {}, headers);
      }
      businessMeta = createBusiness(businessName, id);
      businessId = businessMeta.id;
      role = 'Owner';
      approvedBy = 'SYSTEM';
    } else {
      const defaultBiz = getDefaultBusiness();
      if (users.length === 1) {
        businessId = defaultBiz.id;
        businessMeta = defaultBiz;
        role = 'Owner';
        approvedBy = 'SYSTEM';
      } else {
        businessId = defaultBiz.id;
        businessMeta = defaultBiz;
        role = 'Viewer';
        approvedBy = '';
      }
    }

    const hashedPassword = hashPassword(password);
    const active = 'Yes';

    sheet.appendRow([
      id,
      name,
      email,
      hashedPassword,
      role,
      active,
      approvedBy,
      '', // LastLogin
      0, // FailedAttempts
      '', // LockedUntil
      new Date(), // Timestamp
      businessId
    ]);
    
    logAudit('SIGNUP', id, 'User', id, {}, { email, role }, e.parameter.ip);
    
    if (approvedBy) {
      // Auto-login for first user
      const token = generateToken();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + CONFIG.TOKEN_EXPIRY_HOURS);
      
      const tokenSheet = getSheet(CONFIG.TABS.TOKENS);
      tokenSheet.appendRow([
        token,
        id,
        expiresAt,
        new Date(),
        e.parameter.ip || 'unknown',
        e.parameter.userAgent || 'unknown'
      ]);
      
      return jsonResponse(true, 'Account created successfully!', {
        token: token,
        user: {
          id: id,
          name: name,
          email: email,
          role: role,
          businessId: businessId,
          businessName: businessMeta ? businessMeta.name : '',
          businessCode: businessMeta ? businessMeta.code : ''
        }
      }, headers);
    } else {
      return jsonResponse(true, 'Account created! Waiting for owner approval to login.', {
        pendingApproval: true
      }, headers);
    }
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function handleLogout(token, headers) {
  try {
    if (token) {
      invalidateToken(token);
    }
    return jsonResponse(true, 'Logged out successfully', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function validateToken(token, headers) {
  try {
    if (!token) {
      return jsonResponse(false, 'No token provided', {}, headers);
    }
    
    const userData = getUserByToken(token);
    if (!userData) {
      return jsonResponse(false, 'Invalid token', {}, headers);
    }
    
    if (new Date(userData.expiresAt) < new Date()) {
      invalidateToken(token);
      return jsonResponse(false, 'Token expired', {}, headers);
    }
    
    const user = getUserById(userData.userId);
    if (!user) {
      return jsonResponse(false, 'User not found', {}, headers);
    }
    
    const biz = getBusinessById(user.businessId) || getDefaultBusiness();
    return jsonResponse(true, 'Token valid', {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        businessId: user.businessId,
        businessName: biz.name,
        businessCode: biz.code
      }
    }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

// ============================================
// USER MANAGEMENT
// ============================================

function getUserByToken(token) {
  try {
    const sheet = getSheet(CONFIG.TABS.TOKENS);
    const tokens = sheet.getDataRange().getValues();
    
    for (let i = 1; i < tokens.length; i++) {
      if (tokens[i][0] === token) {
        const user = getUserById(tokens[i][1]);
        return {
          token: tokens[i][0],
          userId: tokens[i][1],
          expiresAt: tokens[i][2],
          createdAt: tokens[i][3],
          businessId: user ? user.businessId : null
        };
      }
    }
    return null;
  } catch (error) {
    return null;
  }
}

function getUserById(userId) {
  try {
    const sheet = getSheet(CONFIG.TABS.USERS);
    const users = sheet.getDataRange().getValues();
    const defaultBiz = getDefaultBusiness();
    const businessColIndex = CONFIG.COLUMNS.USERS.length - 1;
    
    for (let i = 1; i < users.length; i++) {
      if (users[i][0] === userId) {
        const rowBusinessId = (users[i].length > businessColIndex && users[i][businessColIndex]) ? users[i][businessColIndex] : defaultBiz.id;
        if (users[i].length <= businessColIndex || !users[i][businessColIndex]) {
          ensureUserBusinessId(sheet, i + 1, rowBusinessId);
        }
        return {
          id: users[i][0],
          name: users[i][1],
          email: users[i][2],
          passwordHash: users[i][3],
          role: users[i][4],
          active: users[i][5],
          approvedBy: users[i][6],
          lastLogin: users[i][7],
          businessId: rowBusinessId
        };
      }
    }
    return null;
  } catch (error) {
    return null;
  }
}

function invalidateToken(token) {
  try {
    const sheet = getSheet(CONFIG.TABS.TOKENS);
    const tokens = sheet.getDataRange().getValues();
    
    for (let i = tokens.length - 1; i >= 1; i--) {
      if (tokens[i][0] === token) {
        sheet.deleteRow(i + 1);
        return true;
      }
    }
    return false;
  } catch (error) {
    return false;
  }
}

function getUsers(token, headers) {
  try {
    const userData = getUserByToken(token);
    const currentUser = getUserById(userData.userId);
    const businessId = currentUser.businessId || getDefaultBusiness().id;
    const businessIndex = CONFIG.COLUMNS.USERS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    
    const sheet = getSheet(CONFIG.TABS.USERS);
    const data = sheet.getDataRange().getValues();
    
    const users = [];
    for (let i = 1; i < data.length; i++) {
      const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
      if (rowBusinessId !== businessId) continue;
      users.push({
        id: data[i][0],
        name: data[i][1],
        email: data[i][2],
        role: data[i][4],
        active: data[i][5],
        approvedBy: data[i][6],
        lastLogin: data[i][7] ? formatDate(data[i][7]) : 'Never',
        timestamp: data[i][10],
        businessId: rowBusinessId
      });
    }
    
    return jsonResponse(true, { users: users }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function saveUser(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const currentUser = getUserById(userData.userId);
    const businessId = currentUser.businessId || getDefaultBusiness().id;
    
    if (currentUser.role !== 'Owner' && currentUser.role !== 'Manager') {
      return jsonResponse(false, 'Access denied. Only Owners and Managers can create users.', {}, headers);
    }
    
    if (data.role === 'Owner' && currentUser.role !== 'Owner') {
      return jsonResponse(false, 'Only Owners can create other Owners', {}, headers);
    }
    
    const sheet = getSheet(CONFIG.TABS.USERS);
    const users = sheet.getDataRange().getValues();
    
    for (let i = 1; i < users.length; i++) {
      if (users[i][2].toLowerCase() === data.email.toLowerCase()) {
        return jsonResponse(false, 'Email already exists', {}, headers);
      }
    }
    
    if (!data.password || data.password.length < 6) {
      return jsonResponse(false, 'Password must be at least 6 characters', {}, headers);
    }
    
    const id = 'USR' + Date.now();
    const hashedPassword = hashPassword(data.password);
    
    sheet.appendRow([
      id,
      sanitizeInput(data.name),
      data.email.toLowerCase(),
      hashedPassword,
      data.role || 'Viewer',
      'Yes',
      currentUser.id, // Approved by current user
      '',
      0,
      '',
      new Date(),
      businessId
    ]);
    
    logAudit('CREATE_USER', currentUser.id, 'User', id, {}, data, '');
    
    return jsonResponse(true, 'User created successfully!', { id }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function approveUser(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const currentUser = getUserById(userData.userId);
    const businessId = currentUser.businessId || getDefaultBusiness().id;
    
    if (currentUser.role !== 'Owner') {
      return jsonResponse(false, 'Only Owners can approve users', {}, headers);
    }
    
    const sheet = getSheet(CONFIG.TABS.USERS);
    const users = sheet.getDataRange().getValues();
    const businessIndex = CONFIG.COLUMNS.USERS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    
    for (let i = 1; i < users.length; i++) {
      if (users[i][0] === data.userId) {
        const rowBusinessId = getRowBusinessId(users[i], businessIndex, defaultBiz);
        if (rowBusinessId !== businessId) {
          return jsonResponse(false, 'Access denied', {}, headers);
        }
        sheet.getRange(i + 1, 7).setValue(currentUser.id); // Set approvedBy
        sheet.getRange(i + 1, 5).setValue(data.role || 'Viewer'); // Set role
        
        logAudit('APPROVE_USER', currentUser.id, 'User', data.userId, {}, { role: data.role }, '');
        
        return jsonResponse(true, 'User approved successfully!', {}, headers);
      }
    }
    
    return jsonResponse(false, 'User not found', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function deleteUser(userId, token, headers) {
  const userData = getUserByToken(token);
  const currentUser = getUserById(userData.userId);
  
  if (currentUser.role !== 'Owner' && currentUser.role !== 'Manager') {
    return jsonResponse(false, 'Access denied', {}, headers);
  }
  
  if (userId === currentUser.id) {
    return jsonResponse(false, 'Cannot delete yourself', {}, headers);
  }
  
  const businessId = currentUser.businessId || getDefaultBusiness().id;
  return deleteRecord(CONFIG.TABS.USERS, userId, token, 'User', headers, businessId);
}

// ============================================
// DATA LOADING
// ============================================

function loadAllData(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    return jsonResponse(true, {
      sales: getSalesData(businessId),
      products: getProductsData(businessId),
      leads: getLeadsData(businessId),
      expenses: getExpensesData(businessId)
    }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getSales(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    return jsonResponse(true, { sales: getSalesData(businessId) }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getProducts(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    return jsonResponse(true, { products: getProductsData(businessId) }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getLeads(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    return jsonResponse(true, { leads: getLeadsData(businessId) }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getExpenses(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    return jsonResponse(true, { expenses: getExpensesData(businessId) }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getSalesData(businessId) {
  const sheet = getSheet(CONFIG.TABS.SALES);
  const data = sheet.getDataRange().getValues();
  const sales = [];
  const businessIndex = CONFIG.COLUMNS.SALES.length - 1;
  const defaultBiz = getDefaultBusiness().id;
  
  for (let i = 1; i < data.length; i++) {
    const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
    if (rowBusinessId !== businessId) continue;
    sales.push({
      id: data[i][0],
      date: formatDate(data[i][1]),
      customer: data[i][2],
      phone: data[i][3],
      product: data[i][4],
      quantity: data[i][5],
      price: data[i][6],
      total: data[i][7],
      status: data[i][8],
      notes: data[i][9],
      createdBy: data[i][10],
      timestamp: data[i][11]
    });
  }
  
  return sales;
}

function getProductsData(businessId) {
  const sheet = getSheet(CONFIG.TABS.PRODUCTS);
  const data = sheet.getDataRange().getValues();
  const products = [];
  const businessIndex = CONFIG.COLUMNS.PRODUCTS.length - 1;
  const defaultBiz = getDefaultBusiness().id;
  
  for (let i = 1; i < data.length; i++) {
    const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
    if (rowBusinessId !== businessId) continue;
    const stock = parseFloat(data[i][5]) || 0;
    const reorder = parseFloat(data[i][6]) || 0;
    let status = 'in-stock';
    if (stock === 0) status = 'out-of-stock';
    else if (stock <= reorder) status = 'low-stock';
    
    products.push({
      id: data[i][0],
      name: data[i][1],
      sku: data[i][2],
      category: data[i][3],
      price: data[i][4],
      stock: stock,
      reorder: reorder,
      status: status,
      costPrice: data[i][8],
      timestamp: data[i][9]
    });
  }
  
  return products;
}

function getLeadsData(businessId) {
  const sheet = getSheet(CONFIG.TABS.LEADS);
  const data = sheet.getDataRange().getValues();
  const leads = [];
  const businessIndex = CONFIG.COLUMNS.LEADS.length - 1;
  const defaultBiz = getDefaultBusiness().id;
  
  for (let i = 1; i < data.length; i++) {
    const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
    if (rowBusinessId !== businessId) continue;
    leads.push({
      id: data[i][0],
      name: data[i][1],
      phone: data[i][2],
      email: data[i][3],
      company: data[i][4],
      value: data[i][5],
      status: data[i][6],
      notes: data[i][7],
      assignedTo: data[i][8],
      timestamp: data[i][9]
    });
  }
  
  return leads;
}

function getExpensesData(businessId) {
  const sheet = getSheet(CONFIG.TABS.EXPENSES);
  const data = sheet.getDataRange().getValues();
  const expenses = [];
  const businessIndex = CONFIG.COLUMNS.EXPENSES.length - 1;
  const defaultBiz = getDefaultBusiness().id;
  
  for (let i = 1; i < data.length; i++) {
    const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
    if (rowBusinessId !== businessId) continue;
    expenses.push({
      id: data[i][0],
      date: formatDate(data[i][1]),
      category: data[i][2],
      amount: data[i][3],
      vendor: data[i][4],
      notes: data[i][5],
      receiptURL: data[i][6],
      timestamp: data[i][7]
    });
  }
  
  return expenses;
}

// ============================================
// SAVE OPERATIONS
// ============================================

function saveSale(data, token, e, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.SALES);
    
    const id = 'SAL' + Date.now();
    const total = (parseFloat(data.quantity) || 0) * (parseFloat(data.price) || 0);
    
    sheet.appendRow([
      id,
      formatDate(data.date || new Date()),
      sanitizeInput(data.customer),
      sanitizeInput(data.phone),
      sanitizeInput(data.product),
      parseFloat(data.quantity) || 0,
      parseFloat(data.price) || 0,
      total,
      data.status || 'Paid',
      sanitizeInput(data.notes),
      userData.userId,
      new Date(),
      businessId
    ]);

    adjustProductStockByName(data.product, parseFloat(data.quantity) || 0, businessId);
    
    logAudit('CREATE_SALE', userData.userId, 'Sale', id, {}, data, '');
    
    return jsonResponse(true, 'Sale saved successfully!', { id, total }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function adjustProductStockByName(productName, qty, businessId) {
  if (!productName || qty <= 0) return;
  const sheet = getSheet(CONFIG.TABS.PRODUCTS);
  const products = sheet.getDataRange().getValues();
  const businessIndex = CONFIG.COLUMNS.PRODUCTS.length - 1;
  const defaultBiz = getDefaultBusiness().id;
  const nameLower = String(productName).toLowerCase().trim();
  
  for (let i = 1; i < products.length; i++) {
    const rowBusinessId = getRowBusinessId(products[i], businessIndex, defaultBiz);
    if (rowBusinessId !== businessId) continue;
    if (String(products[i][1]).toLowerCase().trim() === nameLower) {
      const stock = parseFloat(products[i][5]) || 0;
      const reorder = parseFloat(products[i][6]) || 0;
      const newStock = Math.max(0, stock - qty);
      let status = 'in-stock';
      if (newStock === 0) status = 'out-of-stock';
      else if (newStock <= reorder) status = 'low-stock';
      
      sheet.getRange(i + 1, 6).setValue(newStock);
      sheet.getRange(i + 1, 8).setValue(status);
      return;
    }
  }
}

function saveProduct(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.PRODUCTS);
    
    const id = 'PRD' + Date.now();
    const stock = parseFloat(data.stock) || 0;
    const reorder = parseFloat(data.reorder) || 0;
    let status = 'in-stock';
    if (stock === 0) status = 'out-of-stock';
    else if (stock <= reorder) status = 'low-stock';
    
    sheet.appendRow([
      id,
      sanitizeInput(data.name),
      sanitizeInput(data.sku),
      sanitizeInput(data.category),
      parseFloat(data.price) || 0,
      stock,
      reorder,
      status,
      parseFloat(data.costPrice) || 0,
      new Date(),
      businessId
    ]);
    
    logAudit('CREATE_PRODUCT', userData.userId, 'Product', id, {}, data, '');
    
    return jsonResponse(true, 'Product saved successfully!', { id }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function updateProduct(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.PRODUCTS);
    const products = sheet.getDataRange().getValues();
    const businessIndex = CONFIG.COLUMNS.PRODUCTS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    
    for (let i = 1; i < products.length; i++) {
      if (products[i][0] === data.id) {
        const rowBusinessId = getRowBusinessId(products[i], businessIndex, defaultBiz);
        if (rowBusinessId !== businessId) {
          return jsonResponse(false, 'Access denied', {}, headers);
        }
        const stock = parseFloat(data.stock) || 0;
        const reorder = parseFloat(data.reorder) || 0;
        let status = 'in-stock';
        if (stock === 0) status = 'out-of-stock';
        else if (stock <= reorder) status = 'low-stock';
        
        sheet.getRange(i + 1, 2).setValue(sanitizeInput(data.name));
        sheet.getRange(i + 1, 3).setValue(sanitizeInput(data.sku));
        sheet.getRange(i + 1, 4).setValue(sanitizeInput(data.category));
        sheet.getRange(i + 1, 5).setValue(parseFloat(data.price) || 0);
        sheet.getRange(i + 1, 6).setValue(stock);
        sheet.getRange(i + 1, 7).setValue(reorder);
        sheet.getRange(i + 1, 8).setValue(status);
        sheet.getRange(i + 1, 9).setValue(parseFloat(data.costPrice) || 0);
        
        logAudit('UPDATE_PRODUCT', userData.userId, 'Product', data.id, products[i], data, '');
        
        return jsonResponse(true, 'Product updated successfully!', {}, headers);
      }
    }
    
    return jsonResponse(false, 'Product not found', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function updateProductStock(productId, newStock, token, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.PRODUCTS);
    const products = sheet.getDataRange().getValues();
    const businessIndex = CONFIG.COLUMNS.PRODUCTS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    
    for (let i = 1; i < products.length; i++) {
      if (products[i][0] === productId) {
        const rowBusinessId = getRowBusinessId(products[i], businessIndex, defaultBiz);
        if (rowBusinessId !== businessId) {
          return jsonResponse(false, 'Access denied', {}, headers);
        }
        const stock = parseFloat(newStock) || 0;
        const reorder = parseFloat(products[i][6]) || 0;
        let status = 'in-stock';
        if (stock === 0) status = 'out-of-stock';
        else if (stock <= reorder) status = 'low-stock';
        
        sheet.getRange(i + 1, 6).setValue(stock);
        sheet.getRange(i + 1, 8).setValue(status);
        
        logAudit('UPDATE_STOCK', userData.userId, 'Product', productId, { stock: products[i][5] }, { stock: stock }, '');
        
        return jsonResponse(true, 'Stock updated!', {}, headers);
      }
    }
    
    return jsonResponse(false, 'Product not found', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function saveLead(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.LEADS);
    
    const id = 'LED' + Date.now();
    
    sheet.appendRow([
      id,
      sanitizeInput(data.name),
      sanitizeInput(data.phone),
      sanitizeInput(data.email),
      sanitizeInput(data.company),
      parseFloat(data.value) || 0,
      data.status || 'New',
      sanitizeInput(data.notes),
      data.assignedTo || userData.userId,
      new Date(),
      businessId
    ]);
    
    logAudit('CREATE_LEAD', userData.userId, 'Lead', id, {}, data, '');
    
    return jsonResponse(true, 'Lead saved successfully!', { id }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function updateLeadStatus(leadId, status, token, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.LEADS);
    const leads = sheet.getDataRange().getValues();
    const businessIndex = CONFIG.COLUMNS.LEADS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    
    for (let i = 1; i < leads.length; i++) {
      if (leads[i][0] === leadId) {
        const rowBusinessId = getRowBusinessId(leads[i], businessIndex, defaultBiz);
        if (rowBusinessId !== businessId) {
          return jsonResponse(false, 'Access denied', {}, headers);
        }
        sheet.getRange(i + 1, 7).setValue(status);
        logAudit('UPDATE_LEAD_STATUS', userData.userId, 'Lead', leadId, { status: leads[i][6] }, { status: status }, '');
        return jsonResponse(true, 'Lead status updated!', {}, headers);
      }
    }
    
    return jsonResponse(false, 'Lead not found', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function saveExpense(data, token, e, headers) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.EXPENSES);
    
    const id = 'EXP' + Date.now();
    
    sheet.appendRow([
      id,
      formatDate(data.date || new Date()),
      sanitizeInput(data.category),
      parseFloat(data.amount) || 0,
      sanitizeInput(data.vendor),
      sanitizeInput(data.notes),
      data.receiptURL || '',
      new Date(),
      businessId
    ]);
    
    logAudit('CREATE_EXPENSE', userData.userId, 'Expense', id, {}, data, '');
    
    return jsonResponse(true, 'Expense saved successfully!', { id }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

// ============================================
// DELETE OPERATIONS
// ============================================

function deleteRecord(sheetName, id, token, entityType, headers, businessId) {
  try {
    const sheet = getSheet(sheetName);
    if (!sheet) {
      throw new Error(sheetName + ' sheet not found');
    }
    
    const data = sheet.getDataRange().getValues();
    const defaultBiz = getDefaultBusiness().id;
    const businessIndex = getBusinessIndexForSheet(sheetName);
    
    for (let i = data.length - 1; i >= 1; i--) {
      if (data[i][0] === id) {
        if (businessIndex >= 0) {
          const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
          if (rowBusinessId !== businessId) {
            return jsonResponse(false, 'Access denied', {}, headers);
          }
        }
        if (entityType === 'User' && data[i][0] === getUserByToken(token).userId) {
          return jsonResponse(false, 'Cannot delete yourself', {}, headers);
        }
        
        const userData = getUserByToken(token);
        logAudit('DELETE_' + entityType.toUpperCase(), userData.userId, entityType, id, data[i], {}, '');
        
        sheet.deleteRow(i + 1);
        return jsonResponse(true, entityType + ' deleted successfully', {}, headers);
      }
    }
    
    return jsonResponse(false, entityType + ' not found', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function deleteSale(id, token, headers) {
  const userData = getUserByToken(token);
  const businessId = userData ? userData.businessId : getDefaultBusiness().id;
  return deleteRecord(CONFIG.TABS.SALES, id, token, 'Sale', headers, businessId);
}

function deleteProduct(id, token, headers) {
  const userData = getUserByToken(token);
  const businessId = userData ? userData.businessId : getDefaultBusiness().id;
  return deleteRecord(CONFIG.TABS.PRODUCTS, id, token, 'Product', headers, businessId);
}

function deleteLead(id, token, headers) {
  const userData = getUserByToken(token);
  const businessId = userData ? userData.businessId : getDefaultBusiness().id;
  return deleteRecord(CONFIG.TABS.LEADS, id, token, 'Lead', headers, businessId);
}

function deleteExpense(id, token, headers) {
  const userData = getUserByToken(token);
  const businessId = userData ? userData.businessId : getDefaultBusiness().id;
  return deleteRecord(CONFIG.TABS.EXPENSES, id, token, 'Expense', headers, businessId);
}

// ============================================
// ANALYTICS & DASHBOARD
// ============================================

function getDashboardStats(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sales = getSalesData(businessId);
    const products = getProductsData(businessId);
    const leads = getLeadsData(businessId);
    const expenses = getExpensesData(businessId);
    
    const totalRevenue = sales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    const netProfit = totalRevenue - totalExpenses;
    const profitMargin = totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(1) : 0;
    
    const today = formatDate(new Date());
    const todaySales = sales.filter(s => s.date === today);
    const todayRevenue = todaySales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    
    const pendingAmount = sales
      .filter(s => s.status === 'Pending' || s.status === 'Partial')
      .reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0);
    
    const lowStockProducts = products.filter(p => p.status === 'low-stock').length;
    const outOfStockProducts = products.filter(p => p.status === 'out-of-stock').length;
    
    return jsonResponse(true, {
      stats: {
        totalRevenue,
        totalExpenses,
        netProfit,
        profitMargin,
        pendingAmount,
        todayRevenue,
        totalSales: sales.length,
        todaySalesCount: todaySales.length,
        totalProducts: products.length,
        lowStockProducts,
        outOfStockProducts,
        totalLeads: leads.length
      }
    }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function getMonthlySalesData(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const sales = getSalesData(businessId);
    const monthlyData = {};
    
    sales.forEach(sale => {
      const month = sale.date.substring(0, 7); // YYYY-MM
      if (!monthlyData[month]) {
        monthlyData[month] = 0;
      }
      monthlyData[month] += parseFloat(sale.total) || 0;
    });
    
    return jsonResponse(true, { monthlyData }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

// ============================================
// SETTINGS & BACKUP
// ============================================

function getSettings(headers, token) {
  try {
    const userData = getUserByToken(token);
    const businessId = userData ? userData.businessId : getDefaultBusiness().id;
    const businessIndex = CONFIG.COLUMNS.SETTINGS.length - 1;
    const defaultBiz = getDefaultBusiness().id;
    const sheet = getSheet(CONFIG.TABS.SETTINGS);
    const data = sheet.getDataRange().getValues();
    const settings = {};
    
    for (let i = 1; i < data.length; i++) {
      const rowBusinessId = getRowBusinessId(data[i], businessIndex, defaultBiz);
      if (rowBusinessId !== businessId) continue;
      settings[data[i][0]] = data[i][1];
    }
    
    return jsonResponse(true, { settings }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function saveSettings(data, token, headers) {
  try {
    const userData = getUserByToken(token);
    const currentUser = getUserById(userData.userId);
    const businessId = currentUser.businessId || getDefaultBusiness().id;
    
    if (currentUser.role !== 'Owner') {
      return jsonResponse(false, 'Only Owners can modify settings', {}, headers);
    }
    
    const sheet = getSheet(CONFIG.TABS.SETTINGS);
    
    for (let key in data) {
      const existingData = sheet.getDataRange().getValues();
      let found = false;
      
      for (let i = 1; i < existingData.length; i++) {
        const rowBusinessId = getRowBusinessId(existingData[i], CONFIG.COLUMNS.SETTINGS.length - 1, getDefaultBusiness().id);
        if (existingData[i][0] === key && rowBusinessId === businessId) {
          sheet.getRange(i + 1, 2).setValue(data[key]);
          sheet.getRange(i + 1, 3).setValue(currentUser.id);
          sheet.getRange(i + 1, 4).setValue(new Date());
          found = true;
          break;
        }
      }
      
      if (!found) {
        sheet.appendRow([key, data[key], currentUser.id, new Date(), businessId]);
      }
    }
    
    logAudit('UPDATE_SETTINGS', currentUser.id, 'Settings', 'SYSTEM', {}, data, '');
    
    return jsonResponse(true, 'Settings saved successfully!', {}, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

function createBackup(token, headers) {
  try {
    const userData = getUserByToken(token);
    const currentUser = getUserById(userData.userId);
    
    if (currentUser.role !== 'Owner') {
      return jsonResponse(false, 'Only Owners can create backups', {}, headers);
    }
    
    const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
    const backupName = 'Backup_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmmss');
    const backup = ss.copy(backupName);
    
    logAudit('CREATE_BACKUP', currentUser.id, 'System', 'BACKUP', {}, { backupId: backup.getId() }, '');
    
    return jsonResponse(true, 'Backup created successfully!', {
      backupId: backup.getId(),
      backupUrl: backup.getUrl()
    }, headers);
  } catch (error) {
    return jsonResponse(false, error.toString(), {}, headers);
  }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function getSheet(name, headers = null) {
  try {
    const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
    let sheet = ss.getSheetByName(name);
    
    if (!sheet) {
      sheet = ss.insertSheet(name);
      if (headers && CONFIG.COLUMNS[headers]) {
        sheet.appendRow(CONFIG.COLUMNS[headers]);
      }
    } else if (headers && CONFIG.COLUMNS[headers]) {
      const expected = CONFIG.COLUMNS[headers];
      const lastCol = sheet.getLastColumn();
      const existing = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
      if (existing.length < expected.length) {
        const missing = expected.slice(existing.length);
        sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
      }
    }
    
    return sheet;
  } catch (error) {
    throw new Error('Failed to access sheet: ' + name);
  }
}

function jsonResponse(success, dataOrMessage, additionalData = {}, headers = {}) {
  const payload = {
    success: success,
    timestamp: new Date().toISOString()
  };
  
  if (success) {
    if (typeof dataOrMessage === 'string') {
      payload.message = dataOrMessage;
    } else {
      Object.assign(payload, dataOrMessage);
    }
    Object.assign(payload, additionalData);
  } else {
    payload.error = dataOrMessage;
  }
  
  // Return JSON response - setHeader doesn't work reliably in all contexts
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatDate(date) {
  if (!date) return '';
  if (typeof date === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    if (/^\d{4}-\d{2}-\d{2}T/.test(date)) return date.split('T')[0];
  }
  
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

function sanitizeInput(input) {
  if (!input) return '';
  return String(input)
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

function logAudit(action, userId, entityType, entityId, oldVal, newVal, ip) {
  try {
    const sheet = getSheet(CONFIG.TABS.AUDIT, 'AUDIT');
    sheet.appendRow([
      new Date(),
      action,
      userId,
      entityType,
      entityId,
      JSON.stringify(oldVal).substring(0, 500),
      JSON.stringify(newVal).substring(0, 500),
      ip || 'unknown'
    ]);
  } catch (e) {
    console.error('Audit log failed:', e);
  }
}

function logError(context, error, e) {
  console.error(`[ERROR] ${context}:`, error);
  if (e && e.parameter) console.error('Request data:', JSON.stringify(e.parameter));
}
