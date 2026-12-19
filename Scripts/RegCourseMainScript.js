
document.addEventListener('DOMContentLoaded', function () {
    // 獲取選課階段及身分
    loadCourseAndRole(function () {
        if (courseSelectCategory.includes(courseSelect) && roleCategory.includes(role)) {
            initializeColumnDisplay(courseSelect, role);
            initializeButtonDisplay(courseSelect);
            loadedViews['cs'] = true;
            SwitchWindow('cs');
        } else {
            location.replace('../Error/HandleError?statusCode=0');
        }
    });
});

// 用來記錄選課階段及身分 全域變數 
var courseSelect = '';
var role = '';
const courseSelectCategory = ["firston", "firstoff", "secondon", "secondoff", "secondoffcfm", "printedadddel", "onlineadddropon", "onlineadddropoff", "onlineadddropcfm", "printedwithdrawal", "systemclose", "systemclose2_3", "systemcloseassign", "adddropoverlapping"];
const roleCategory = ["Student", "TA"];

// 用來記錄哪些 Partial View 已經載入
const loadedViews = {};

// table id 及 url 對應關係
const loadButtons = {
    cs: '_CoursesSelected',
    wl: '_WaitingList',
    csl: '_CourseSelectingList',
    tl: '_TrackingList',
    fdl: '_FailingDroppingList',
    stl: '_StuTimeList',
    cal: '_CourseAddingList',
    cdl: '_CourseDeletingList',
    calc: '_CourseAddDropChangeLog'
};

// 點擊每個按鈕時顯示對應的 Partial View
Object.keys(loadButtons).forEach(id => {
    document.getElementById(id + 'LoadBtn').addEventListener('click', function () {
        const url = loadButtons[id];

        //檢查該 Partial View 是否已經載入
        //20260602 cdl 因為加退選清單裡面有一些資訊是會變動的，所以先不做載入一次後就不再載入的限制
        if (!loadedViews[id] || id == 'cdl' || id == 'calc') {
            // 尚未載入，通過 AJAX 請求載入
            loadPartialView(id, url);
        }
        // 遞補清單每次點擊都重新取得總筆數
        if (id === 'wl') {
            loadWaitingListCount();
        }
        if (id === 'csl') {
            loadRegisterListCount();
        }
    });
});

// 載入登記清單總筆數
function loadRegisterListCount() {
    fetch('getRegisterListCount')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                document.getElementById('cslTotalCnt').textContent = data.total;
            }
        })
        .catch(error => console.error('Error loading register list count:', error));
}

// 載入遞補清單總筆數
function loadWaitingListCount() {
    fetch('getWaitingListCount')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                document.getElementById('wlTotalCnt').textContent = data.total;
            }
        })
        .catch(error => console.error('Error loading waiting list count:', error));
}

function loadCourseAndRole(callback) {
    // 20260312 huang74 為了解決放在不同 application 上
    // 1. 取得完整路徑並分割成陣列 (例如: ["", "RegCourseMVC", "Home", "getCourseSelect"])
    const segments = window.location.pathname.split('/').filter(Boolean);

    // 2. 移除最後兩個 segment (Controller: Home, Action: getCourseSelect)
    // slice(0, -2) 會保留除了最後兩個以外的所有內容
    const basePathSegments = segments.slice(0, -2);

    // 3. 重新組合 basePath (如果是在根目錄，basePath 為空字串)
    const basePath = basePathSegments.length > 0 ? '/' + basePathSegments.join('/') : '';

    // 4. 組合成目標路徑
    const targetPath = `${window.location.origin}${basePath}/Main/getCourseRole`;



    fetch(targetPath, {
        method: 'GET'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success && data.courseSelect != '' && data.role != '') {
                courseSelect = data.courseSelect;
                role = data.role;

                if (typeof callback === 'function') {
                    callback();
                }
            } else {
                updateAndShowModal('failMsgModal', 'Operation failed', 'Login timed out, please log in again!');
            }
        })
        .catch(error => {
            console.error('Request failed: ' + error);
            updateAndShowModal('failMsgModal', 'Operation failed', 'Please log in again!');
        });
}

// 用 AJAX 載入 Partial View
function loadPartialView(id, url) {
    const div = document.getElementById(id + 'Div');

    fetch(url)
        .then(response => {
            if (!response.ok) {
                throw new Error('Network response failed.');
            }
            return response.text();
        })
        .then(data => {
            div.innerHTML = data;
            if (courseSelect === '' || role === '') {
                loadCourseAndRole(function () {
                    initializeColumnDisplay(courseSelect, role);
                });

            } else {
                initializeColumnDisplay(courseSelect, role);
            }

            loadedViews[id] = true; //成功載入後 標記該部分視圖已經載入

            //針對登記清單判斷 那些 btn 要開關
            if (id === 'csl') {
                cslMode = 'sorting';
                if (role != 'Student') {
                    cslMode = '';
                }
                tableDragBtnDisCtrl(cslMode);

                //20260401 huang74 洧丞提出 加退選期間 (secondon) , 加退選衝堂 (adddropoverlapping) 不要顯示 登記清單自願序 , 編輯自願序按鈕
                if (courseSelect === 'adddropoverlapping' || courseSelect === 'secondon') {
                    document.getElementById('cslSeqDiv').style.display = 'none';
                    togglePriorityColumn(false);
                }
                else {
                    document.getElementById('cslSeqDiv').style.display = 'block';
                    togglePriorityColumn(true);
                }
            }
        })
        .catch(error => {
            console.error('Error loading partial view:', error);
        });

}

// 用 AJAX 載入正課/實習課清單
function loadPartialViewWithCallback(id, url, callback) {
    const div = document.getElementById(id + 'Div');

    fetch(url)
        .then(response => {
            if (!response.ok) {
                throw new Error('Network response failed.');
            }
            return response.text();
        })
        .then(data => {
            div.innerHTML = data;

            if (typeof callback === 'function') {
                callback();
            }
        })
        .catch(error => {
            console.error('Error loading partial view:', error);
        });
}

function SwitchWindow(tableId) {
    var tableList = ['cs', 'wl', 'csl', 'tl', 'fdl', 'stl', 'cal', 'cdl', 'calc'];
    tableList.forEach(table => {
        document.getElementById(table + 'Form').style.display = "none";
    })

    if (tableId != '') {
        document.getElementById(tableId + 'Form').style.display = "block";
    }
}

function tableDragBtnDisCtrl(mode) {

    // 'sorting' 或 'dragging'
    if (mode === 'sorting') {
        //顯示 編輯志願序 按鈕
        document.getElementById('cslSeqEditBtn').classList.remove("d-none");
        document.getElementById('cslSeqSaveBtn').classList.add("d-none");
        document.getElementById('cslSeqCancelBtn').classList.add("d-none");
        document.getElementById('cslSaveBtn').classList.remove("d-none");
    } else if (mode === 'dragging') {
        //顯示 儲存 & 取消 按鈕
        document.getElementById('cslSeqEditBtn').classList.add("d-none");
        document.getElementById('cslSeqSaveBtn').classList.remove("d-none");
        document.getElementById('cslSeqCancelBtn').classList.remove("d-none");
        document.getElementById('cslSaveBtn').classList.add("d-none");
    } else {
        //學生角色進來 所有功能要開啟
        document.getElementById('cslSeqEditBtn').classList.add("d-none");
        document.getElementById('cslSeqSaveBtn').classList.add("d-none");
        document.getElementById('cslSeqCancelBtn').classList.add("d-none");
        document.getElementById('cslSaveBtn').classList.add("d-none");
    }
}

// 根據需求清除相關 Partial View
function clearOtherViews(viewsToClear) {
    viewsToClear.forEach(id => {
        const element = document.getElementById(id + 'Div');
        if (element) {
            element.style.display = 'none'; // 隱藏區塊
            element.innerHTML = 'Fetching the list... hang tight!';  // 清空內容
            loadedViews[id] = false;  // 標記該部分視圖為未載入
        }
    });
}

function loadPartialViews(viewData, callback) {

    let viewPromises = [];

    //這裡將 clearOtherViews 包装進 Promise。
    //雖然清理動作通常是同步的，但透過 Promise 化，可以確保它能被納入後續的 Promise.all 流程中，強制要求先清理完畢，才能執行 then 後面的顯示邏輯。
    viewPromises.push(new Promise(function (resolve) {
        clearOtherViews(viewData);
        resolve();
    }));

    Promise.all(viewPromises)
        .then(function () {

            // 只有第一個須重新載入
            if (viewData.length > 0) {
                const url = loadButtons[viewData[0]];
                viewPromises.push(loadPartialView(viewData[0], url));
            }

            viewData.forEach(function (view) {
                const element = document.getElementById(view + 'Div');
                if (element) {
                    element.style.display = 'block'; // 顯示該區塊
                }
            });

            if (typeof callback === 'function') {
                callback();
            }

        })
        .catch(function (error) {
            console.error('Error loading partial view:', error);
        });
}

function updateAndShowModal(modal, title, body) {
    var titleId = 'confirmMsgTitle';
    var bodyId = 'confirmMsgBody';

    if (modal === 'failMsgModal') {
        titleId = 'failMsgTitle';
        bodyId = 'failMsgBody';
    }

    var titleElement = document.getElementById(titleId);
    var bodyElement = document.getElementById(bodyId);

    titleElement.innerText = title;
    bodyElement.innerText = body;

    var modal = new bootstrap.Modal(document.getElementById(modal));
    modal.show();
}

// 讀取Session，避免 session 提前失效
// Heartbeat 是一個保持 Session 存活（keep - alive）並偵測 Session 是否遺失的輕量端點。它讀取 Session 值，藉由「存取 Session」這個動作重置伺服器端的 Session 滑動逾時（sliding expiration），避免使用者在操作選課期間 Session 提前過期。
var hndHeartbeat = setInterval(function () {
    var xhr = new XMLHttpRequest();

    // 20260312 huang74 為了解決放在不同 application 上
    // 1. 取得完整路徑並分割成陣列 (例如: ["", "RegCourseMVC", "Home", "getCourseSelect"])
    const segments = window.location.pathname.split('/').filter(Boolean);

    // 2. 移除最後兩個 segment (Controller: Home, Action: getCourseSelect)
    // slice(0, -2) 會保留除了最後兩個以外的所有內容
    const basePathSegments = segments.slice(0, -2);

    // 3. 重新組合 basePath (如果是在根目錄，basePath 為空字串)
    const basePath = basePathSegments.length > 0 ? '/' + basePathSegments.join('/') : '';

    // 4. 組合成目標路徑
    const targetPath = `${window.location.origin}${basePath}/Main/Heartbeat`;

    xhr.open("POST", targetPath, true);
    xhr.send();
}, 15 * 60 * 1000);

var idleCounter = 0;
var idleLimit = 1200; //倒數總秒數

var showCountdown = function () {
    document.getElementById("spnCountdown").textContent = idleLimit - idleCounter;
}

var hndIdleDetect = setInterval(function () {
    idleCounter++;
    showCountdown();
    if (idleCounter == idleLimit) {
        clearInterval(hndHeartbeat);
        location.replace('../Error/HandleError?statusCode=3');
    }
}, 1000);

document.documentElement.addEventListener("mousemove", function () {
    idleCounter = 0;
});


var stuNum = '';
var oldStuNum = '';

const intervalId = setInterval(function () {

}, 60 * 1000);

function chkStuNum() {

    // 20260312 huang74 為了解決放在不同 application 上
    // 1. 取得完整路徑並分割成陣列 (例如: ["", "RegCourseMVC", "Home", "getCourseSelect"])
    const segments = window.location.pathname.split('/').filter(Boolean);

    // 2. 移除最後兩個 segment (Controller: Home, Action: getCourseSelect)
    // slice(0, -2) 會保留除了最後兩個以外的所有內容
    const basePathSegments = segments.slice(0, -2);

    // 3. 重新組合 basePath (如果是在根目錄，basePath 為空字串)
    const basePath = basePathSegments.length > 0 ? '/' + basePathSegments.join('/') : '';

    // 4. 組合成目標路徑
    const targetPath = `${window.location.origin}${basePath}/Main/getStuNum`;


    fetch(targetPath, {
        method: 'GET'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                if (oldStuNum === '') {
                    oldStuNum = data.stuNum;
                } else {
                    if (oldStuNum != data.stuNum) {
                        if (confirm('The system has detected that another user is currently using the system.')) {
                            clearInterval(intervalId);
                        }
                    }
                }

            }
        })
        .catch(error => {
            console.error('Request failed: ' + error);
        });
}

// 特殊字元檢查
function hasPotentialInjection(formData) {
    // 此 Regex 模擬 ASP.NET 的安全檢查：尋找 < 後面接 A-Z, !, / 的情況
    const dangerRegex = /<[a-zA-Z!/]/;

    for (let [key, value] of formData.entries()) {
        if (typeof value === 'string' && dangerRegex.test(value)) {
            console.warn(`攔截到危險欄位: ${key} = ${value}`);
            return true; // 發現危險字元
        }
    }
    return false;
}

