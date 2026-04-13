// ==================== Supabase 配置 ====================
// TODO: 替换为你的 Supabase 配置
const SUPABASE_URL = "https://iyeganwolvuzyqnzjgep.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml5ZWdhbndvbHZ1enlxbnpqZ2VwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwNTkyMjEsImV4cCI6MjA5MTYzNTIyMX0.grzFnMCoWp3EQNzPNhfQyja1uHMWwPuh2Rmzo1dw_U8";

const RANK_TABLE = 'rankings';

// 当前用户
let currentUser = null;
let currentUserToken = null;
let isLocalMode = false;

// Supabase REST API 请求封装
async function supabaseRequest(endpoint, method = 'GET', body = null) {
    const token = localStorage.getItem('supabase_token');

    const headers = {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const options = { method, headers };
    if (body) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, options);
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || data.error?.message || '请求失败');
    }
    return data;
}

// ==================== 登录/注册 ====================
function showLoginPage() {
    document.getElementById('loginPage').style.display = 'flex';
    document.getElementById('mainApp').style.display = 'none';
    const userInfo = document.getElementById('userInfo');
    if (userInfo) userInfo.style.display = 'none';
}

function showMainApp() {
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('mainApp').style.display = 'block';
    const userInfo = document.getElementById('userInfo');
    if (userInfo) userInfo.style.display = 'flex';
}

function updateUserDisplay(user) {
    if (user) {
        // Bmob 注册时 username 就是邮箱
        const email = user.username || user.email || '';
        document.getElementById('userEmail').textContent = email;
        showMainApp();
    } else {
        showLoginPage();
    }
}

async function handleLogin() {
    const email = document.getElementById('emailInput').value.trim();
    const password = document.getElementById('passwordInput').value;
    const tip = document.getElementById('loginTip');

    if (!email || !password) {
        tip.textContent = '请输入邮箱和密码';
        return;
    }

    tip.textContent = '登录中...';

    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const result = await response.json();
        if (!response.ok) {
            tip.textContent = '登录失败：' + (result.message || result.error?.message || '未知错误');
            return;
        }

        currentUser = result.user;
        currentUserToken = result.access_token;
        localStorage.setItem('supabase_token', result.access_token);
        localStorage.setItem('supabase_user', JSON.stringify(result.user));

        tip.textContent = '';
        document.getElementById('passwordInput').value = '';
        loadAllData();
        updateUserDisplay(currentUser);
        updateRank();
    } catch (err) {
        tip.textContent = '登录失败：' + err.message;
    }
}

async function handleRegister() {
    const email = document.getElementById('emailInput').value.trim();
    const password = document.getElementById('passwordInput').value;
    const tip = document.getElementById('loginTip');

    if (!email || !password) {
        tip.textContent = '请输入邮箱和密码';
        return;
    }

    if (password.length < 6) {
        tip.textContent = '密码至少6位';
        return;
    }

    tip.textContent = '注册中...';

    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const result = await response.json();
        if (!response.ok) {
            tip.textContent = '注册失败：' + (result.message || result.error?.message || '未知错误');
            return;
        }

        currentUser = result.user;
        currentUserToken = result.access_token;
        localStorage.setItem('supabase_token', result.access_token);
        localStorage.setItem('supabase_user', JSON.stringify(result.user));

        // 初始化用户数据
        await initUserData();

        tip.textContent = '注册成功！';
        document.getElementById('passwordInput').value = '';
        updateUserDisplay(currentUser);
        loadAllData();
    } catch (err) {
        tip.textContent = '注册失败：' + err.message;
    }
}

function handleLogout() {
    currentUser = null;
    currentUserToken = null;
    localStorage.removeItem('supabase_token');
    localStorage.removeItem('supabase_user');
    updateUserDisplay(null);
}

// 监听登录状态
checkLoginStatus();

async function checkLoginStatus() {
    // 尝试从 localStorage 获取 token
    const savedToken = localStorage.getItem('supabase_token');
    const savedUser = localStorage.getItem('supabase_user');
    if (savedToken && savedUser) {
        try {
            currentUserToken = savedToken;
            currentUser = JSON.parse(savedUser);

            // 验证 token 是否有效
            const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${savedToken}`
                }
            });

            if (!response.ok) {
                throw new Error('Invalid token');
            }

            showMainApp();
            loadAllData();
            updateUserDisplay(currentUser);
            updateRank();
            return;
        } catch (e) {
            // token 无效，清除
            localStorage.removeItem('supabase_token');
            localStorage.removeItem('supabase_user');
            currentUser = null;
            currentUserToken = null;
        }
    }
    showLoginPage();
}

// 初始化用户数据
async function initUserData() {
    if (!currentUser) return;
    try {
        await supabaseRequest('user_data', 'POST', {
            user_id: currentUser.id,
            records: [],
            checkins: [],
            profile: DEFAULT_USER_PROFILE,
            weightHistory: {}
        });
    } catch (e) {
        console.error('Init user data error:', e);
    }
}

// ==================== 数据同步 ====================
// 加载云端数据
async function loadCloudData() {
    if (!currentUser) return null;
    try {
        const data = await supabaseRequest(`user_data?user_id=eq.${currentUser.id}&limit=1`, 'GET');
        if (data && data.length > 0) {
            return data[0];
        }
    } catch (e) {
        console.error('Load cloud data error:', e);
    }
    return null;
}

// 保存到云端
async function saveToCloud(data) {
    if (!currentUser) return;
    try {
        // 检查是否已存在数据
        const existing = await supabaseRequest(`user_data?user_id=eq.${currentUser.id}&limit=1`, 'GET');

        if (existing && existing.length > 0) {
            // 更新已有记录
            const recordId = existing[0].id;
            await supabaseRequest(`user_data?id=eq.${recordId}`, 'PATCH', {
                records: data.records || [],
                checkins: data.checkins || [],
                profile: data.profile || {},
                weightHistory: data.weightHistory || {}
            });
        } else {
            // 创建新记录
            await supabaseRequest('user_data', 'POST', {
                user_id: currentUser.id,
                records: data.records || [],
                checkins: data.checkins || [],
                profile: data.profile || {},
                weightHistory: data.weightHistory || {}
            });
        }
    } catch (e) {
        console.error('Save to cloud error:', e);
    }
}

// 加载所有数据（优先云端，本地作为备用）
async function loadAllData() {
    if (!currentUser) return;

    const cloudData = await loadCloudData();
    if (cloudData) {
        // 用云端数据覆盖本地
        saveData({ records: cloudData.records || [], createdAt: new Date().toISOString() });
        saveCheckins(cloudData.checkins || []);
        if (cloudData.profile) saveUserProfile(cloudData.profile);
        if (cloudData.weightHistory) saveWeightHistory(cloudData.weightHistory);
    }
    // 如果云端没有数据，保持本地数据不变

    // 刷新显示
    updateStats();
    updateCheckinButton();
    updateTodayWorkout();
    updateTodayRecordsList();
    updateCalendar();
    updateWeekView();
    updateRecords();
}

// ==================== 数据管理 ====================
const STORAGE_KEY = 'fitness_tracker_v3';
const CHECKIN_KEY = 'fitness_checkins_v3';
const USER_PROFILE_KEY = 'fitness_user_profile';
const WEIGHT_HISTORY_KEY = 'fitness_weight_history';

// ==================== 用户信息 ====================
const DEFAULT_USER_PROFILE = {
    weight: 70,      // 体重 kg
    height: 170,    // 身高 cm
    gender: 'male',  // male / female
    experience: 1,    // 训练经验年数
    nickname: '',     // 排行榜昵称
    lastNicknameChange: '' // 上次修改昵称的时间（格式：YYYY-MM）
};

function getUserProfile() {
    const data = localStorage.getItem(USER_PROFILE_KEY);
    return data ? JSON.parse(data) : { ...DEFAULT_USER_PROFILE };
}

function saveUserProfile(profile) {
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
    if (currentUser) {
        saveToCloud({ profile: profile });
    }
}

// 体重历史记录
function getWeightHistory() {
    const data = localStorage.getItem(WEIGHT_HISTORY_KEY);
    return data ? JSON.parse(data) : {};
}

function saveWeightHistory(history) {
    localStorage.setItem(WEIGHT_HISTORY_KEY, JSON.stringify(history));
    if (currentUser) {
        saveToCloud({ weightHistory: history });
    }
}

// 获取指定日期的体重（如果没有记录，返回用户默认体重）
function getWeightForDate(dateStr) {
    const profile = getUserProfile();
    const history = getWeightHistory();
    return history[dateStr] || profile.weight;
}

// 记录今日体重
function recordWeight(dateStr, weight) {
    const history = getWeightHistory();
    history[dateStr] = weight;
    saveWeightHistory(history);
}

// 计算 BMI
function getBMI() {
    const profile = getUserProfile();
    const heightM = profile.height / 100;
    return profile.weight / (heightM * heightM);
}

// 获取经验等级
function getExperienceLevel() {
    const profile = getUserProfile();
    if (profile.experience >= 3) return '高级';
    if (profile.experience >= 1) return '中级';
    return '新手';
}

// 各肌群的参考最大训练量（基于体重比和经验）
const MUSCLE_MAX_VOLUME = {
    chest: {新手: 150, 中级: 300, 高级: 500},
    back: {新手: 150, 中级: 300, 高级: 500},
    shoulder: {新手: 80, 中级: 150, 高级: 250},
    legs: {新手: 200, 中级: 400, 高级: 700},
    arms: {新手: 60, 中级: 120, 高级: 200},
    core: {新手: 50, 中级: 100, 高级: 150}
};

// 计算热量消耗
function calculateCalories(category, setsData, dateStr) {
    // 获取该日期的体重
    const weight = dateStr ? getWeightForDate(dateStr) : getUserProfile().weight;
    const met = EXERCISES[category]?.met || 4;
    const totalReps = setsData.reduce((sum, s) => sum + (parseInt(s.reps) || 0), 0);
    const hours = (totalReps * 30) / 3600;
    return Math.round(met * weight * hours * 1.05);
}

// 获取恢复系数：根据距离上次训练该肌群的天数
function getRecoveryFactor(category) {
    const data = getData();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 查找最近一次训练该肌群的日期
    let lastWorkoutDays = -1; // -1 表示没有历史记录

    data.records.forEach(record => {
        if (record.category === category) {
            const recordDate = new Date(record.date);
            recordDate.setHours(0, 0, 0, 0);
            const daysDiff = Math.floor((today - recordDate) / (1000 * 60 * 60 * 24));

            if (daysDiff >= 0 && (lastWorkoutDays === -1 || daysDiff < lastWorkoutDays)) {
                lastWorkoutDays = daysDiff;
            }
        }
    });

    // 如果没有任何该肌群的训练记录（新手第一次练这个部位），恢复系数为1.0（正常）
    if (lastWorkoutDays === -1) {
        return 1.0;
    }

    // 恢复系数判定：
    // 14天内没练过该肌群 -> 恢复系数 1.3（强度增加30%）
    // 7-14天没练 -> 恢复系数 1.15（强度增加15%）
    // 7天内练过 -> 恢复系数 1.0（正常）
    if (lastWorkoutDays > 14) {
        return 1.3;
    } else if (lastWorkoutDays > 7) {
        return 1.15;
    }
    return 1.0;
}

// 计算强度等级（基于相对训练量）
function calculateIntensity(category, setsData, dateStr) {
    const expLevel = getExperienceLevel();
    // 获取该日期的体重（用于自重训练计算）
    const weight = dateStr ? getWeightForDate(dateStr) : getUserProfile().weight;

    // 计算总训练量 = Σ(重量 × 次数)
    // 自重训练（如重量为0）用体重的15%作为参考重量（更符合实际负荷感）
    const totalVolume = setsData.reduce((sum, s) => {
        const w = parseFloat(s.weight) || 0;
        const reps = parseInt(s.reps) || 0;
        // 重量为0时，视为自重训练，用体重的15%作为有效重量
        const effectiveWeight = w > 0 ? w : weight * 0.15;
        return sum + effectiveWeight * reps;
    }, 0);

    // 计算恢复系数：距离上次训练该肌群多少天
    const recoveryFactor = getRecoveryFactor(category);

    // 该肌群的参考最大训练量
    const maxVolume = MUSCLE_MAX_VOLUME[category]?.[expLevel] || 200;

    // 计算相对强度百分比（考虑恢复系数）
    const adjustedVolume = totalVolume * recoveryFactor;
    const relativeIntensity = (adjustedVolume / maxVolume) * 100;

    if (relativeIntensity >= 90) {
        return { level: '高', color: '#dc2626' };
    } else if (relativeIntensity >= 50) {
        return { level: '中', color: '#f59e0b' };
    }
    return { level: '低', color: '#22c55e' };
}

function getData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return { records: [], createdAt: new Date().toISOString() };

    const parsed = JSON.parse(data);
    // 数据迁移：把旧格式 [12, 10, 8] 转成新格式 [{weight, reps}, ...]
    let migrated = false;
    parsed.records = parsed.records.map(record => {
        if (Array.isArray(record.sets) && record.sets.length > 0) {
            if (typeof record.sets[0] === 'number') {
                migrated = true;
                const cat = record.category || 'chest';
                const dateStr = record.date || getTodayStr();
                return {
                    ...record,
                    sets: record.sets.map(reps => ({ weight: 8, reps: reps })),
                    calories: record.calories || calculateCalories(cat, record.sets.map(r => ({ reps: r, weight: 8 })), dateStr),
                    intensity: record.intensity || calculateIntensity(cat, record.sets.map(r => ({ reps: r, weight: 8 })), dateStr).level
                };
            }
        }
        return record;
    });

    if (migrated) {
        saveData(parsed);
    }

    return parsed;
}

function getCheckins() {
    const data = localStorage.getItem(CHECKIN_KEY);
    return data ? JSON.parse(data) : [];
}

function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    // 同步到云端
    if (currentUser) {
        saveToCloud({ records: data.records });
    }
}

function saveCheckins(checkins) {
    localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkins));
    // 同步到云端
    if (currentUser) {
        saveToCloud({ checkins: checkins });
    }
}

function addRecord(record) {
    const data = getData();

    // 查找同一天是否有相同动作的记录
    const existingIndex = data.records.findIndex(
        r => r.date === record.date && r.exercise === record.exercise
    );

    if (existingIndex !== -1) {
        // 合并记录：将新组数追加到现有记录
        const existing = data.records[existingIndex];
        existing.sets = [...existing.sets, ...record.sets];
        // 重新计算热量和强度
        existing.calories = calculateCalories(record.category, existing.sets, record.date);
        existing.intensity = calculateIntensity(record.category, existing.sets, record.date).level;
    } else {
        // 新增记录
        data.records.push(record);
    }

    data.records.sort((a, b) => new Date(b.date) - new Date(a.date));
    saveData(data);

    // 更新打卡列表
    const checkins = getCheckins();
    if (!checkins.includes(record.date)) {
        checkins.push(record.date);
        checkins.sort();
        saveCheckins(checkins);
    }
}

function getTodayStr() {
    return formatDateStr(new Date());
}

function formatDateStr(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// ==================== 动作数据库 ====================
const EXERCISES = {
    chest: {
        name: '胸部',
        icon: '🫁',
        met: 5,
        exercises: ['杠铃卧推', '上斜哑铃卧推', '下斜卧推', '哑铃推胸', '双杠臂屈伸', '绳索夹胸', '蝴蝶机夹胸', '哑铃飞鸟', '龙门架夹胸', '俯卧撑', '卧姿哑铃划船', '胸前锤式拉伸']
    },
    back: {
        name: '背部',
        icon: '🔙',
        met: 5,
        exercises: ['引体向上', '高位下拉', '杠铃划船', '单臂哑铃划船', 'T杠划船', '坐姿划船', '面拉', '直臂下压', '山羊挺身', '硬拉', '绳索V把下拉', '背阔肌下拉']
    },
    shoulder: {
        name: '肩部',
        icon: '💪',
        met: 4.5,
        exercises: ['哑铃推肩', '阿诺德推举', '侧平举', '俯身飞鸟', '前平举', '面拉', '耸肩', '绳索侧平举', '倒立撑', '头顶推举']
    },
    legs: {
        name: '腿部',
        icon: '🦵',
        met: 6,
        exercises: ['深蹲', '腿举', '罗马尼亚硬拉', '腿弯举', '腿伸展', '提踵', '箭步蹲', '臀推', '保加利亚蹲', '哈克深蹲', '腿内收', '腿外展']
    },
    arms: {
        name: '手臂',
        icon: '💪',
        met: 4,
        exercises: ['杠铃弯举', '哑铃弯举', '锤式弯举', '绳索下压', '过顶伸展', '集中弯举', 'EZ杆弯举', '双杠臂屈伸', '俯身锤式弯举', '器械弯举']
    },
    core: {
        name: '核心',
        icon: '🔥',
        met: 3.5,
        exercises: ['卷腹', '平板支撑', '俄罗斯转体', '登山者', '死虫', '鸟狗', '悬垂举腿', '健腹轮', '仰卧抬腿', '侧支撑']
    }
};

// 用户体重设置（默认70kg，可通过设置调整）
let userWeight = 70;

// ==================== 训练计划 ====================
const WEEKLY_PLAN = {
    0: { name: '周日', type: 'workout', label: '胸部+三头', icon: '🫁', exercises: ['杠铃卧推', '上斜哑铃卧推', '绳索夹胸', '过顶伸展'] },
    1: { name: '周一', type: 'workout', label: '背部+二头', icon: '🔙', exercises: ['引体向上', '杠铃划船', '单臂哑铃划船', '锤式弯举'] },
    2: { name: '周二', type: 'workout', label: '腿部', icon: '🦵', exercises: ['深蹲', '罗马尼亚硬拉', '腿弯举', '腿伸展'] },
    3: { name: '周三', type: 'rest', label: '休息日', exercises: [] },
    4: { name: '周四', type: 'workout', label: '肩部', icon: '💪', exercises: ['哑铃推肩', '侧平举', '俯身飞鸟', '面拉'] },
    5: { name: '周五', type: 'rest', label: '休息日', exercises: [] },
    6: { name: '周六', type: 'workout', label: '背部+核心', icon: '🔥', exercises: ['引体向上', '硬拉', '高位下拉', '卷腹'] }
};

// ==================== 统计数据 ====================
function getStats() {
    const checkins = getCheckins();
    const today = new Date();
    const todayStr = getTodayStr();
    const year = today.getFullYear();
    const month = today.getMonth();

    const totalDays = checkins.length;

    // 连续天数：只计算训练日，休息日跳过不中断
    let streak = 0;
    let checkDate = new Date(today);
    checkDate.setHours(0, 0, 0, 0);

    // 从今天或昨天开始往前数
    if (!checkins.includes(todayStr)) {
        checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
        const ds = formatDateStr(checkDate);
        const dayOfWeek = checkDate.getDay();
        const dayPlan = WEEKLY_PLAN[dayOfWeek];

        if (dayPlan?.type === 'rest') {
            // 休息日：跳过，不中断连续
            checkDate.setDate(checkDate.getDate() - 1);
            continue;
        }

        if (checkins.includes(ds)) {
            // 训练日且已打卡：连续天数+1
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        } else {
            // 训练日但未打卡：连续中断
            break;
        }
    }

    // 本月训练天数
    const monthDays = checkins.filter(d => {
        const dt = new Date(d);
        return dt.getFullYear() === year && dt.getMonth() === month;
    }).length;

    // 本周打卡率
    const dayOfWeek = today.getDay();
    const weekDays = dayOfWeek === 0 ? 7 : dayOfWeek;
    const weekCheckins = checkins.filter(d => {
        const dt = new Date(d);
        const diff = Math.floor((today - dt) / (1000 * 60 * 60 * 24));
        return diff >= 0 && diff < weekDays;
    }).length;
    const weekRate = weekDays > 0 ? Math.round((weekCheckins / weekDays) * 100) : 0;

    return { totalDays, streak, monthDays, weekRate };
}

function updateStats() {
    const stats = getStats();
    document.getElementById('totalDays').textContent = stats.totalDays;
    document.getElementById('streakCount').textContent = stats.streak;
    document.getElementById('monthDays').textContent = stats.monthDays;
    document.getElementById('weekRate').textContent = stats.weekRate;

    const ring = document.getElementById('rateRing');
    const circumference = 2 * Math.PI * 52;
    const offset = circumference - (stats.weekRate / 100) * circumference;
    ring.style.strokeDashoffset = offset;
}

// ==================== 今日训练 ====================
function updateTodayWorkout() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const plan = WEEKLY_PLAN[dayOfWeek];
    const checkins = getCheckins();
    const todayStr = getTodayStr();
    const isChecked = checkins.includes(todayStr);

    document.getElementById('greetingText').textContent = getGreeting();
    document.getElementById('dayBadge').textContent = plan.name;
    document.getElementById('todayTitle').textContent = plan.type === 'rest' ? '休息日' : `${plan.icon || ''} ${plan.label}训练`.trim();

    const status = document.getElementById('todayStatus');
    status.textContent = plan.type === 'rest' ? '好好休息' : (isChecked ? '已完成' : '未完成');

    const exercisesEl = document.getElementById('todayExercises');
    if (plan.type === 'rest') {
        exercisesEl.innerHTML = '<div class="today-exercise" style="justify-content: center; color: var(--text-muted);">今天好好休息，明天继续努力</div>';
    } else {
        exercisesEl.innerHTML = plan.exercises.map(ex => `
            <div class="today-exercise">
                <span class="today-exercise-name">${ex}</span>
                <span class="today-exercise-sets">3-4×8-12</span>
            </div>
        `).join('');
    }
}

function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return '早上好';
    if (hour < 17) return '下午好';
    return '晚上好';
}

// ==================== 打卡按钮 ====================
function updateCheckinButton() {
    const btn = document.getElementById('checkinBtn');
    const icon = document.getElementById('checkinIcon');
    const label = document.getElementById('checkinLabel');
    const tip = document.getElementById('checkinTip');
    const checkins = getCheckins();

    if (checkins.includes(getTodayStr())) {
        btn.classList.add('checked');
        icon.textContent = '✓';
        label.textContent = '今日已完成';
        tip.textContent = '太棒了！继续保持 💪';
    } else {
        btn.classList.remove('checked');
        icon.textContent = '✓';
        label.textContent = '完成训练';
        tip.textContent = '点击按钮记录今日打卡';
    }
}

function handleCheckin() {
    const checkins = getCheckins();
    if (checkins.includes(getTodayStr())) return;

    checkins.push(getTodayStr());
    checkins.sort();
    saveCheckins(checkins);

    const btn = document.getElementById('checkinBtn');
    btn.style.transform = 'scale(0.96)';
    setTimeout(() => btn.style.transform = '', 150);

    updateStats();
    updateCheckinButton();
    updateTodayWorkout();
    updateCalendar();
    updateRecords();
    updateTodayRecordsList();
    updateRank(); // 更新排行榜
}

// ==================== 排行榜 ====================
async function updateRank() {
    if (!currentUser) return;

    const stats = getStats();
    const profile = getUserProfile();
    // 如果没设置昵称，用邮箱@前面的部分作为默认昵称
    const nickname = profile.nickname || (currentUser.email || '匿名用户').split('@')[0];

    try {
        // 检查是否已存在排名记录
        const existing = await supabaseRequest(`rankings?user_id=eq.${currentUser.id}&limit=1`, 'GET');

        if (existing && existing.length > 0) {
            // 更新已有记录
            const recordId = existing[0].id;
            await supabaseRequest(`rankings?id=eq.${recordId}`, 'PATCH', {
                nickname: nickname,
                streak: stats.streak,
                totalDays: stats.totalDays
            });
        } else {
            // 创建新记录
            await supabaseRequest('rankings', 'POST', {
                user_id: currentUser.id,
                nickname: nickname,
                streak: stats.streak,
                totalDays: stats.totalDays
            });
        }
    } catch (e) {
        console.error('Update rank error:', e);
    }
}

async function loadRankList() {
    const container = document.getElementById('rankList');

    try {
        const data = await supabaseRequest('rankings?order=streak.desc&limit=10', 'GET');

        if (!data || data.length === 0) {
            container.innerHTML = `
                <div class="rank-empty">
                    <span class="rank-empty-icon">🏆</span>
                    <p>暂无排行数据</p>
                    <p class="empty-sub">打卡后即可上榜</p>
                </div>
            `;
            return;
        }

        let html = '';
        let rank = 1;
        data.forEach((item) => {
            const topClass = rank <= 3 ? `top-${rank}` : '';
            html += `
                <div class="rank-card ${topClass}">
                    <div class="rank-position">${rank}</div>
                    <div class="rank-info">
                        <div class="rank-nickname">${item.nickname || '匿名用户'}</div>
                        <div class="rank-streak">连续 ${item.streak} 天 · 共 ${item.totalDays} 天</div>
                    </div>
                </div>
            `;
            rank++;
        });

        container.innerHTML = html;
    } catch (e) {
        console.error('Load rank error:', e);
        container.innerHTML = '<div class="rank-loading">加载失败</div>';
    }
}

function updateRankDisplay() {
    loadRankList();
}

// ==================== 今日训练记录列表 ====================
function updateTodayRecordsList() {
    const container = document.getElementById('todayRecordsList');
    const data = getData();
    const todayStr = getTodayStr();

    const todayRecords = data.records.filter(r => r.date === todayStr);

    if (todayRecords.length === 0) {
        container.innerHTML = '<div class="records-empty-small">暂无训练记录</div>';
        return;
    }

    container.innerHTML = todayRecords.map((record, idx) => `
        <div class="record-card">
            <div class="record-card-header">
                <span class="record-exercise-name">${record.exercise}</span>
                <span class="record-category">${EXERCISES[record.category]?.name || record.category}</span>
                <button class="delete-record-btn" onclick="deleteRecord('${todayStr}', '${record.exercise}')">×</button>
            </div>
            <div class="record-stats-row">
                <span class="record-stat">
                    <span class="stat-icon">🔥</span>
                    <span>${record.calories || 0}kcal</span>
                </span>
                <span class="record-stat intensity-${record.intensity}">
                    <span class="stat-icon">⚡</span>
                    <span>${record.intensity || '低'}强度</span>
                </span>
            </div>
            <div class="record-sets-list">
                ${record.sets.map((set, i) => `
                    <span class="record-set-tag">${i + 1}组: ${set.weight > 0 ? set.weight + 'kg × ' : ''}${set.reps}次</span>
                `).join('')}
            </div>
        </div>
    `).join('');
}

// 删除指定记录
function deleteRecord(dateStr, exercise) {
    if (!confirm('确定删除这条记录吗？')) return;

    const data = getData();
    data.records = data.records.filter(r => !(r.date === dateStr && r.exercise === exercise));
    saveData(data);

    // 如果当天没有记录了，从打卡列表移除
    const remainingRecords = data.records.filter(r => r.date === dateStr);
    if (remainingRecords.length === 0) {
        const checkins = getCheckins();
        const newCheckins = checkins.filter(d => d !== dateStr);
        saveCheckins(newCheckins);
    }

    // 刷新显示
    updateStats();
    updateCheckinButton();
    updateTodayWorkout();
    updateTodayRecordsList();
    updateCalendar();
}

// ==================== 日历 ====================
let currentCalMonth = new Date();

function updateCalendar() {
    const grid = document.getElementById('calGrid');
    const monthLabel = document.getElementById('calMonth');
    const checkins = getCheckins();
    const weightHistory = getWeightHistory();

    const year = currentCalMonth.getFullYear();
    const month = currentCalMonth.getMonth();
    monthLabel.textContent = `${year}年${month + 1}月`;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = formatDateStr(new Date());

    // 本月已打卡天数
    let monthCount = 0;
    checkins.forEach(d => {
        const dt = new Date(d);
        if (dt.getFullYear() === year && dt.getMonth() === month) monthCount++;
    });
    document.getElementById('calMonthCount').textContent = monthCount;

    grid.innerHTML = '';

    // 上月空白
    for (let i = 0; i < firstDay; i++) {
        grid.innerHTML += '<div class="cal-day empty"></div>';
    }

    // 当月日期
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        let classes = 'cal-day';
        let weightHtml = '';

        if (dateStr === today) classes += ' today';
        else if (dateStr > today) classes += ' future';
        if (checkins.includes(dateStr)) classes += ' checked';

        // 如果有体重记录，显示在下方
        if (weightHistory[dateStr]) {
            weightHtml = `<span class="cal-day-weight">${weightHistory[dateStr]}</span>`;
        }

        grid.innerHTML += `<div class="${classes}"><span class="day-num">${day}</span>${weightHtml}</div>`;
    }
}

function prevCalMonth() {
    currentCalMonth.setMonth(currentCalMonth.getMonth() - 1);
    updateCalendar();
}

function nextCalMonth() {
    currentCalMonth.setMonth(currentCalMonth.getMonth() + 1);
    updateCalendar();
}

// ==================== 训练计划页 ====================
function updateWeekView() {
    const container = document.getElementById('weekView');
    const today = new Date().getDay();

    container.innerHTML = Object.entries(WEEKLY_PLAN).map(([dayNum, plan]) => {
        const isToday = parseInt(dayNum) === today;

        if (plan.type === 'rest') {
            return `
                <div class="week-day rest ${isToday ? 'today' : ''}">
                    <div class="week-day-header">
                        <div class="week-day-info">
                            <span class="week-day-name">${plan.name}</span>
                            <span class="week-day-type">好好休息</span>
                        </div>
                        <span class="week-day-badge rest">休息</span>
                    </div>
                </div>
            `;
        }

        return `
            <div class="week-day ${isToday ? 'today' : ''}">
                <div class="week-day-header">
                    <div class="week-day-info">
                        <span class="week-day-name">${plan.name}</span>
                        <span class="week-day-type">${plan.icon} ${plan.label}</span>
                    </div>
                    <span class="week-day-badge workout">训练</span>
                </div>
                <div class="week-day-exercises">
                    ${plan.exercises.map(ex => `<span class="exercise-tag">${ex}</span>`).join('')}
                </div>
            </div>
        `;
    }).join('');
}

// ==================== 打卡记录页 ====================
function updateRecords() {
    const list = document.getElementById('recordsList');
    const data = getData();
    const checkins = getCheckins();

    if (checkins.length === 0) {
        list.innerHTML = `
            <div class="records-empty">
                <span class="empty-icon">📝</span>
                <p>还没有打卡记录</p>
                <p class="empty-sub">开始你的第一次训练吧</p>
            </div>
        `;
        return;
    }

    const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const sortedCheckins = [...checkins].reverse();

    list.innerHTML = sortedCheckins.map(dateStr => {
        const date = new Date(dateStr);
        const dayRecords = data.records.filter(r => r.date === dateStr);
        const exerciseNames = dayRecords.map(r => r.exercise).slice(0, 3).join('、');
        const more = dayRecords.length > 3 ? `等${dayRecords.length}个动作` : '';
        const totalCalories = dayRecords.reduce((sum, r) => sum + (r.calories || 0), 0);

        return `
            <div class="record-card">
                <div class="record-card-header">
                    <span class="record-exercise-name">${date.getMonth() + 1}月${date.getDate()}日 ${weekDays[date.getDay()]}</span>
                    <span class="record-category">${dayRecords.length}个动作</span>
                </div>
                <div class="record-stats-row">
                    <span class="record-stat">
                        <span class="stat-icon">🔥</span>
                        <span>${totalCalories}kcal</span>
                    </span>
                </div>
                <div class="record-sets-list">
                    <span class="record-set-tag" style="background: var(--bg-secondary); color: var(--text-secondary);">${exerciseNames}${more}</span>
                </div>
            </div>
        `;
    }).join('');
}

// ==================== 弹窗逻辑 ====================
let currentCategory = null;
let currentExercise = null;
let currentSetsData = []; // 存储 {weight, reps} 对象数组
let isBodyweight = false; // 是否是自重训练

function openModal() {
    document.getElementById('modalOverlay').classList.add('show');
    resetModal();
}

function closeModal() {
    document.getElementById('modalOverlay').classList.remove('show');
}

function resetModal() {
    currentCategory = null;
    currentExercise = null;
    currentSetsData = [];
    isBodyweight = false;

    // 重置所有步骤
    document.querySelectorAll('.modal-step').forEach(s => s.classList.remove('active'));
    document.getElementById('step1').classList.add('active');

    // 重置选择状态
    document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('selected'));
    document.querySelectorAll('.exercise-btn').forEach(b => b.classList.remove('selected'));

    // 重置自重训练开关
    document.getElementById('bodyweightToggle').checked = false;

    // 重置组数输入
    renderSetsInput();
}

function showStep2() {
    document.querySelectorAll('.modal-step').forEach(s => s.classList.remove('active'));
    document.getElementById('step2').classList.add('active');
}

function showStep3(isFromBack) {
    // 如果是从步骤3返回，不重置数据
    if (!isFromBack) {
        currentSetsData = [{ weight: '', reps: '' }];
    }

    document.querySelectorAll('.modal-step').forEach(s => s.classList.remove('active'));
    document.getElementById('step3').classList.add('active');

    document.getElementById('selectedExercise').textContent =
        `${EXERCISES[currentCategory].icon} ${currentExercise}`;

    renderSetsInput();
}

function renderSetsInput() {
    const container = document.getElementById('setsContainer');
    const weightDisplay = isBodyweight ? 'none' : 'block';

    container.innerHTML = currentSetsData.map((setData, i) => `
        <div class="set-input-item">
            <span class="set-num">第${i + 1}组</span>
            <input type="number" class="weight-input" placeholder="重量(kg)" min="0" max="500" data-set="${i}" value="${setData.weight || ''}" style="display: ${weightDisplay}">
            <input type="number" class="reps-input" placeholder="次数" min="1" max="30" data-set="${i}" value="${setData.reps || ''}">
        </div>
    `).join('');

    // 绑定重量输入事件
    container.querySelectorAll('.weight-input').forEach(input => {
        input.addEventListener('input', (e) => {
            const idx = parseInt(e.target.dataset.set);
            currentSetsData[idx] = currentSetsData[idx] || { weight: '', reps: '' };
            currentSetsData[idx].weight = e.target.value;
        });
    });

    // 绑定次数输入事件
    container.querySelectorAll('.reps-input').forEach(input => {
        input.addEventListener('input', (e) => {
            const idx = parseInt(e.target.dataset.set);
            currentSetsData[idx] = currentSetsData[idx] || { weight: '', reps: '' };
            currentSetsData[idx].reps = e.target.value;
        });
    });
}

function addSet() {
    currentSetsData.push({ weight: '', reps: '' });
    renderSetsInput();
}

function removeSet() {
    if (currentSetsData.length > 1) {
        currentSetsData.pop();
        renderSetsInput();
    }
}

function saveRecord() {
    const validSets = currentSetsData.filter(s => s.reps && parseInt(s.reps) > 0);
    if (!currentExercise || validSets.length === 0) {
        alert('请至少完成一组记录');
        return;
    }

    const todayStr = getTodayStr();
    const calories = calculateCalories(currentCategory, validSets, todayStr);
    const intensity = calculateIntensity(currentCategory, validSets, todayStr);

    const record = {
        date: getTodayStr(),
        category: currentCategory,
        exercise: currentExercise,
        sets: validSets.map(s => ({
            weight: isBodyweight ? 0 : (parseFloat(s.weight) || 0),
            reps: parseInt(s.reps)
        })),
        calories: calories,
        intensity: intensity.level
    };

    addRecord(record);
    closeModal();
    resetModal();

    // 刷新所有显示
    updateStats();
    updateCheckinButton();
    updateTodayWorkout();
    updateTodayRecordsList();
    updateCalendar();
    updateRecords();
}

// 绑定事件
document.getElementById('addRecordBtn').addEventListener('click', openModal);
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
});
document.getElementById('backToCategory').addEventListener('click', () => {
    document.querySelectorAll('.modal-step').forEach(s => s.classList.remove('active'));
    document.getElementById('step1').classList.add('active');
});
document.getElementById('backToExercise').addEventListener('click', showStep2);
document.getElementById('addSetBtn').addEventListener('click', addSet);
document.getElementById('removeSetBtn').addEventListener('click', removeSet);
document.getElementById('saveRecordBtn').addEventListener('click', saveRecord);

// 自重训练开关
document.getElementById('bodyweightToggle').addEventListener('change', (e) => {
    isBodyweight = e.target.checked;
    renderSetsInput();
});

// 部位选择
document.querySelectorAll('.category-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');

        currentCategory = btn.dataset.category;
        const category = EXERCISES[currentCategory];

        document.getElementById('exerciseList').innerHTML = category.exercises.map(ex =>
            `<button class="exercise-btn" data-exercise="${ex}">${ex}</button>`
        ).join('');

        // 绑定动作选择
        document.querySelectorAll('.exercise-btn').forEach(eb => {
            eb.addEventListener('click', () => {
                document.querySelectorAll('.exercise-btn').forEach(b => b.classList.remove('selected'));
                eb.classList.add('selected');

                // 检查是否选择了不同的动作
                const isNewExercise = currentExercise !== eb.dataset.exercise;
                currentExercise = eb.dataset.exercise;

                // 只有选择新动作时才重置数据
                if (isNewExercise) {
                    currentSetsData = [{ weight: '', reps: '' }];
                }
                showStep3(!isNewExercise);
            });
        });

        showStep2();
    });
});

// ==================== 页面切换 ====================
function switchTab(tabId) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

    document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
    document.getElementById(tabId).classList.add('active');

    if (tabId === 'calendar') updateCalendar();
    if (tabId === 'plan') updateWeekView();
    if (tabId === 'records') updateRecords();
    if (tabId === 'settings') loadSettings();
    if (tabId === 'rank') updateRankDisplay();
}

// ==================== 设置页面 ====================
function loadSettings() {
    const profile = getUserProfile();

    // 设置昵称、体重和身高
    document.getElementById('settingsNickname').value = profile.nickname || '';
    document.getElementById('settingsWeight').value = profile.weight;
    document.getElementById('settingsHeight').value = profile.height;
    document.getElementById('settingsExperience').value = profile.experience;

    // 设置性别
    document.querySelectorAll('.gender-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.gender === profile.gender);
    });

    // 更新昵称提示
    updateNicknameTip();

    // 计算并显示 BMI
    updateBMIDisplay();

    // 显示体重记录历史
    displayWeightHistory();
}

function updateNicknameTip() {
    const profile = getUserProfile();
    const tip = document.getElementById('nicknameTip');
    const currentMonth = getCurrentMonth();

    if (profile.lastNicknameChange === currentMonth) {
        tip.textContent = '本月已修改，下月可再次修改';
        tip.style.color = '#f59e0b';
    } else {
        tip.textContent = '每月可修改一次';
        tip.style.color = 'var(--text-muted)';
    }
}

function displayWeightHistory() {
    const container = document.getElementById('weightHistory');
    const history = getWeightHistory();
    const todayStr = getTodayStr();

    // 获取最近7天的记录
    const recentRecords = [];
    const today = new Date();
    for (let i = 0; i < 7; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const ds = formatDateStr(d);
        if (history[ds]) {
            recentRecords.push({ date: ds, weight: history[ds] });
        }
    }

    if (recentRecords.length === 0) {
        container.innerHTML = '<p style="color: var(--text-muted); font-size: 13px;">暂无记录</p>';
        return;
    }

    container.innerHTML = recentRecords.map(r => {
        const date = new Date(r.date);
        const dateStr = date.getMonth() + 1 + '月' + date.getDate() + '日';
        return `
            <div class="weight-history-item">
                <span class="date">${dateStr}</span>
                <span class="weight">${r.weight}kg</span>
            </div>
        `;
    }).join('');
}

function handleRecordWeight() {
    const input = document.getElementById('todayWeightInput');
    const weight = parseFloat(input.value);

    if (!weight || weight < 30 || weight > 200) {
        alert('请输入有效的体重（30-200kg）');
        return;
    }

    const todayStr = getTodayStr();
    recordWeight(todayStr, weight);

    // 同时更新默认体重
    const profile = getUserProfile();
    profile.weight = weight;
    saveUserProfile(profile);

    input.value = '';
    displayWeightHistory();
    updateBMIDisplay();
    alert('体重已记录！');
}

function updateBMIDisplay() {
    const profile = getUserProfile();
    const todayStr = getTodayStr();
    // 优先用今日体重记录，否则用默认体重
    const currentWeight = getWeightForDate(todayStr);
    const bmi = currentWeight / Math.pow(profile.height / 100, 2);
    const bmiValueEl = document.getElementById('bmiValue');
    const bmiRangeEl = document.getElementById('bmiRange');

    bmiValueEl.textContent = bmi.toFixed(1);

    if (bmi < 18.5) {
        bmiRangeEl.textContent = '偏瘦';
        bmiRangeEl.className = 'bmi-range';
    } else if (bmi < 24) {
        bmiRangeEl.textContent = '正常';
        bmiRangeEl.className = 'bmi-range normal';
    } else if (bmi < 28) {
        bmiRangeEl.textContent = '超重';
        bmiRangeEl.className = 'bmi-range overweight';
    } else {
        bmiRangeEl.textContent = '肥胖';
        bmiRangeEl.className = 'bmi-range obese';
    }
}

// 验证昵称格式（字母、数字、特殊符号、中文）
function isValidNickname(nickname) {
    if (!nickname || nickname.length === 0) return false;
    if (nickname.length > 20) return false; // 最长20字符
    // 只允许字母、数字、中文、常用特殊符号
    return /^[a-zA-Z0-9\u4e00-\u9fa5_\-\.]+$/.test(nickname);
}

// 获取当前月份字符串
function getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

async function saveSettings() {
    const nickname = document.getElementById('settingsNickname').value.trim();
    const weight = parseFloat(document.getElementById('settingsWeight').value) || 70;
    const height = parseFloat(document.getElementById('settingsHeight').value) || 170;
    const experience = parseInt(document.getElementById('settingsExperience').value) || 0;
    const gender = document.querySelector('.gender-btn.active')?.dataset.gender || 'male';

    // 验证昵称格式
    if (!isValidNickname(nickname)) {
        alert('昵称格式不正确！只能使用字母、数字、中文或特殊符号（_-.)，长度不超过20字符');
        return;
    }

    const profile = getUserProfile();
    const currentMonth = getCurrentMonth();

    // 检查昵称是否变化
    if (nickname !== profile.nickname) {
        // 检查是否当月已修改过昵称
        if (profile.lastNicknameChange === currentMonth) {
            alert('本月已修改过昵称，请下个月再修改');
            return;
        }

        // 检查昵称是否已被使用
        try {
            // 检查昵称是否已被其他用户使用
            const existingNickname = await supabaseRequest(`nicknames?nickname=eq.${encodeURIComponent(nickname)}&user_id=not.eq.${currentUser.id}&limit=1`, 'GET');
            if (existingNickname && existingNickname.length > 0) {
                alert('该昵称已被使用，请选择其他昵称');
                return;
            }

            // 删除旧的昵称记录
            if (profile.nickname) {
                await supabaseRequest(`nicknames?user_id=eq.${currentUser.id}`, 'DELETE');
            }

            // 创建新的昵称记录
            await supabaseRequest('nicknames', 'POST', {
                nickname: nickname,
                user_id: currentUser.id
            });

            profile.lastNicknameChange = currentMonth;
        } catch (e) {
            console.error('Nickname check error:', e);
        }
    }

    profile.nickname = nickname;
    profile.weight = weight;
    profile.height = height;
    profile.experience = experience;
    profile.gender = gender;

    saveUserProfile(profile);
    updateBMIDisplay();
    updateRank(); // 更新排行榜
    alert('设置已保存！');
}

function clearAllData() {
    if (confirm('确定要清除所有数据吗？此操作不可恢复！')) {
        if (confirm('再次确认：所有打卡记录和设置都将被删除！')) {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(CHECKIN_KEY);
            localStorage.removeItem(USER_PROFILE_KEY);
            localStorage.removeItem(WEIGHT_HISTORY_KEY);
            location.reload();
        }
    }
}

// ==================== 初始化 ====================
function init() {
    // 绑定登录/注册按钮
    document.getElementById('loginBtn').addEventListener('click', handleLogin);
    document.getElementById('registerBtn').addEventListener('click', handleRegister);
    document.getElementById('logoutBtn').addEventListener('click', handleLogout);

    // 回车登录
    document.getElementById('passwordInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleLogin();
    });

    // 绑定打卡
    document.getElementById('checkinBtn').addEventListener('click', handleCheckin);

    // 绑定日历
    document.getElementById('prevMonth').addEventListener('click', prevCalMonth);
    document.getElementById('nextMonth').addEventListener('click', nextCalMonth);

    // 绑定导航
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // 绑定设置页面
    document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
    document.getElementById('clearDataBtn').addEventListener('click', clearAllData);
    document.getElementById('recordWeightBtn').addEventListener('click', handleRecordWeight);

    // 绑定性别选择
    document.querySelectorAll('.gender-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    // 初始化数据
    updateStats();
    updateCheckinButton();
    updateTodayWorkout();
    updateTodayRecordsList();
    updateCalendar();
    updateWeekView();
    updateRecords();
}

document.addEventListener('DOMContentLoaded', init);
