function initializeColumnDisplay(courseSelect, role) {

    if (courseSelect === 'firston') {
        for (var i = 0; i < document.querySelectorAll('.firstOnDisCtrl').length; i++) {
            document.querySelectorAll('.firstOnDisCtrl')[i].style.display = "none";
        }
    }
    else if (courseSelect === 'firstoff') {
        for (var i = 0; i < document.querySelectorAll('.firstOffDisCtrl').length; i++) {
            document.querySelectorAll('.firstOffDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'secondon') {
        for (var i = 0; i < document.querySelectorAll('.secondOnDisCtrl').length; i++) {
            document.querySelectorAll('.secondOnDisCtrl')[i].style.display = "none";
        }
    }
    else if (courseSelect === 'secondoff') {
        for (var i = 0; i < document.querySelectorAll('.secondOffDisCtrl').length; i++) {
            document.querySelectorAll('.secondOffDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'secondoffcfm') {
        for (var i = 0; i < document.querySelectorAll('.secondOffCfmDisCtrl').length; i++) {
            document.querySelectorAll('.secondOffCfmDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
    }
    else if (courseSelect === 'printedadddel') {
        for (var i = 0; i < document.querySelectorAll('.printedAddDelDisCtrl').length; i++) {
            document.querySelectorAll('.printedAddDelDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'onlineadddropon') {
        for (var i = 0; i < document.querySelectorAll('.printedAddDelDisCtrl').length; i++) {
            document.querySelectorAll('.printedAddDelDisCtrl')[i].style.display = "none";
        }
        for (var i = 0; i < document.querySelectorAll('.onlineAddDropOnDisCtrl').length; i++) {
            document.querySelectorAll('.onlineAddDropOnDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'onlineadddropoff') {
        for (var i = 0; i < document.querySelectorAll('.printedAddDelDisCtrl').length; i++) {
            document.querySelectorAll('.printedAddDelDisCtrl')[i].style.display = "none";
        }
        for (var i = 0; i < document.querySelectorAll('.onlineAddDropOffDisCtrl').length; i++) {
            document.querySelectorAll('.onlineAddDropOffDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'onlineadddropcfm') {
        for (var i = 0; i < document.querySelectorAll('.printedAddDelDisCtrl').length; i++) {
            document.querySelectorAll('.printedAddDelDisCtrl')[i].style.display = "none";
        }
        for (var i = 0; i < document.querySelectorAll('.onlineAddDropCfmDisCtrl').length; i++) {
            document.querySelectorAll('.onlineAddDropCfmDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
        document.querySelectorAll(".disabledCtrl select").forEach(function (select) {
            select.disabled = true;
        });
    }
    else if (courseSelect === 'printedwithdrawal') {
        for (var i = 0; i < document.querySelectorAll('.printedWithdrawalDisCtrl').length; i++) {
            document.querySelectorAll('.printedWithdrawalDisCtrl')[i].style.display = "none";
        }
        document.querySelectorAll(".disabledCtrl input").forEach(function (input) {
            input.disabled = true;
        });
    }
    else if (courseSelect === 'adddropoverlapping') {

        for (var i = 0; i < document.querySelectorAll('.addDropOverlappingDisCtrl').length; i++) {
            document.querySelectorAll('.addDropOverlappingDisCtrl')[i].style.display = "none";
        }

    }

    if ((role === "TA") && (courseSelect === 'firston' || courseSelect === 'firstoff' || courseSelect === 'secondon')) {
        for (var i = 0; i < document.querySelectorAll('.TADisCtrl').length; i++) {
            document.querySelectorAll('.TADisCtrl')[i].style.display = "none";
        }
    }

    var icons = document.querySelectorAll(".reserveInfoIcon");

    icons.forEach(function (icon) {
        icon.onclick = function () {
            new bootstrap.Modal(document.getElementById("ReserveInfoModal")).show();
        };
    });

}

function btnDisCtrl(btns) {
    btns.forEach(btn => {
        document.getElementById(btn + "LoadBtn").parentElement.classList.add("d-none");
    })
}

// 根據選課階段來控制表、按鈕、啟始頁
function initializeButtonDisplay(courseSelect) {
    if (courseSelect === 'firston') {
        //20260313 洧丞要求 firston 不用開啟 wl	遞補清單
        btnDisCtrl(['cal', 'cdl', 'calc', 'wl']);
    }
    else if (courseSelect === 'firstoff') {
        btnDisCtrl(['csl', 'cal', 'cdl', 'calc']);
    }
    else if (courseSelect === 'secondon') {
        btnDisCtrl(['cal', 'cdl', 'calc']);
    }
    else if (courseSelect === 'secondoff') {
        btnDisCtrl(['csl', 'tl', 'cal', 'cdl', 'calc']);
    }
    else if (courseSelect === 'secondoffcfm') {
        btnDisCtrl(['wl', 'csl', 'tl', 'fdl', 'cal', 'cdl', 'calc']);
    }
    else if (courseSelect === 'printedadddel') {
        btnDisCtrl(['csl', 'tl', 'fdl']);
    }
    else if (courseSelect === 'onlineadddropon') {
        btnDisCtrl(['csl', 'tl', 'fdl']);        
    }
    else if (courseSelect === 'onlineadddropoff') {
        btnDisCtrl(['csl', 'tl', 'fdl']);
    }
    else if (courseSelect === 'onlineadddropcfm') {
        btnDisCtrl(['csl', 'tl']);
    }
    else if (courseSelect === 'printedwithdrawal') {
        btnDisCtrl(['wl', 'csl', 'tl', 'fdl', 'cal', 'cdl', 'calc']);
    }
    else if (courseSelect === 'adddropoverlapping') {
    }
    else if (courseSelect === '') {
        btnDisCtrl(['cs', 'wl', 'csl', 'tl', 'fdl', 'stl', 'cal', 'cdl', 'calc']);
    }
}

function togglePriorityColumn(show) {
    const table = document.getElementById('cslTable');
    if (!table) {
        console.warn("找不到表格 #cslTable，可能尚未載入");
        return;
    }

    // 選取所有 tr 的第一個欄位 (th 或 td)
    const firstColumns = table.querySelectorAll('tr th:first-child, tr td:first-child');

    firstColumns.forEach(cell => {
        if (show) {
            // 顯示：移除 display 設定
            cell.style.removeProperty('display');
        } else {
            // 隱藏：強制寫入最高權重的隱藏樣式
            cell.style.setProperty('display', 'none', 'important');
        }
    });

    //console.log("自動切換完成，隱藏狀態：" + !show + "，影響列數：" + firstColumns.length);
}
