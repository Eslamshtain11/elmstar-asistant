// تطبيق سكرتير المستر
class AccountingApp {
    constructor() {
        this.payments = JSON.parse(localStorage.getItem('payments')) || [];
        this.currentPage = 'dashboard';
        this.charts = {};
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.updateDashboard();
        this.populateMonthFilters();
        this.setCurrentDate();
        
        // Load guest codes if user is logged in (not guest)
        if (authManager && !authManager.isGuest && authManager.currentUser) {
            this.loadGuestCodes();
        }
    }

    // إعداد مستمعي الأحداث
    setupEventListeners() {
        // قائمة التنقل
        document.querySelectorAll('.menu-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const page = e.currentTarget.dataset.page;
                if (page) {
                    this.navigateToPage(page);
                }
                // إغلاق القائمة الجانبية بعد النقر على أي عنصر
                const sidebar = document.getElementById('sidebar');
                if (sidebar) {
                    sidebar.classList.remove('open');
                }
            });
        });

        // زر القائمة للهواتف
        const menuToggle = document.getElementById('menuToggle');
        const sidebar = document.getElementById('sidebar');
        if (menuToggle) {
            menuToggle.addEventListener('click', () => {
                sidebar.classList.toggle('open');
            });
        }

        // نموذج إضافة دفعة
        const paymentForm = document.getElementById('paymentForm');
        if (paymentForm) {
            paymentForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.addPayment();
            });
        }

        // فلتر الشهر والبحث
        const monthFilter = document.getElementById('monthFilter');
        const searchInput = document.getElementById('searchInput');
        
        if (monthFilter) {
            monthFilter.addEventListener('change', () => this.filterPayments());
        }
        
        if (searchInput) {
            searchInput.addEventListener('input', () => this.filterPayments());
        }

        // البحث المتقدم
        const advancedSearchBtn = document.getElementById('advancedSearchBtn');
        if (advancedSearchBtn) {
            advancedSearchBtn.addEventListener('click', () => this.performAdvancedSearch());
        }

        // أزرار التصدير
        const exportMonthlyBtn = document.getElementById('exportMonthlyBtn');
        const exportAllBtn = document.getElementById('exportAllBtn');
        const generatePdfBtn = document.getElementById('generatePdfBtn');

        if (exportMonthlyBtn) {
            exportMonthlyBtn.addEventListener('click', () => this.exportMonthlyData());
        }
        
        if (exportAllBtn) {
            exportAllBtn.addEventListener('click', () => this.exportAllData());
        }
        
        if (generatePdfBtn) {
            generatePdfBtn.addEventListener('click', () => this.generatePdfReport());
        }
    }

    // التنقل بين الصفحات
    navigateToPage(page) {
        // إخفاء جميع الصفحات
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.menu-item').forEach(item => item.classList.remove('active'));

        // إظهار الصفحة المحددة
        document.getElementById(page).classList.add('active');
        document.querySelector(`[data-page="${page}"]`).classList.add('active');

        this.currentPage = page;

        // تحديث المحتوى حسب الصفحة
        switch(page) {
            case 'dashboard':
                this.updateDashboard();
                break;
            case 'monthly-report':
                this.displayMonthlyReport();
                break;
            case 'statistics':
                this.updateCharts();
                break;
            case 'guest-management':
                this.loadGuestCodes();
                break;
        }

        // إغلاق القائمة الجانبية على الهواتف
        document.getElementById('sidebar').classList.remove('open');
    }

    // إضافة دفعة جديدة
    addPayment() {
        const form = document.getElementById('paymentForm');
        const formData = new FormData(form);
        
        const payment = {
            id: Date.now().toString(),
            studentName: formData.get('studentName').trim(),
            groupName: formData.get('groupName').trim(),
            amount: parseFloat(formData.get('amount')),
            date: formData.get('paymentDate'),
            timestamp: new Date().toISOString()
        };

        // التحقق من صحة البيانات
        if (!this.validatePayment(payment)) {
            return;
        }

        // إضافة الدفعة
        this.payments.push(payment);
        this.saveData();
        
        // إعادة تعيين النموذج
        form.reset();
        this.setCurrentDate();
        
        // إظهار رسالة نجاح
        this.showToast('تم حفظ الدفعة بنجاح!', 'success');
        
        // تحديث لوحة التحكم
        this.updateDashboard();
    }

    // التحقق من صحة بيانات الدفعة
    validatePayment(payment) {
        let isValid = true;
        
        // مسح الأخطاء السابقة
        document.querySelectorAll('.error-message').forEach(error => error.textContent = '');

        // التحقق من اسم الطالب
        if (!payment.studentName) {
            document.getElementById('studentNameError').textContent = 'اسم الطالب مطلوب';
            isValid = false;
        }

        // التحقق من اسم المجموعة
        if (!payment.groupName) {
            document.getElementById('groupNameError').textContent = 'اسم المجموعة مطلوب';
            isValid = false;
        }

        // التحقق من المبلغ
        if (!payment.amount || payment.amount <= 0) {
            document.getElementById('amountError').textContent = 'المبلغ يجب أن يكون أكبر من صفر';
            isValid = false;
        }

        // التحقق من التاريخ
        if (!payment.date) {
            document.getElementById('paymentDateError').textContent = 'تاريخ الدفع مطلوب';
            isValid = false;
        }

        return isValid;
    }

    // تحديث لوحة التحكم
    updateDashboard() {
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        
        // حساب إحصائيات الشهر الحالي
        const currentMonthPayments = this.payments.filter(payment => {
            const paymentDate = new Date(payment.date);
            return paymentDate.getMonth() === currentMonth && paymentDate.getFullYear() === currentYear;
        });

        const totalThisMonth = currentMonthPayments.reduce((sum, payment) => sum + payment.amount, 0);
        const uniqueStudents = new Set(this.payments.map(p => p.studentName)).size;
        const paymentsThisMonth = currentMonthPayments.length;
        
        // العثور على أفضل شهر
        const monthlyTotals = this.getMonthlyTotals();
        const bestMonth = this.getBestMonth(monthlyTotals);

        // تحديث الإحصائيات
        document.getElementById('totalThisMonth').textContent = `${totalThisMonth.toLocaleString('ar-EG')} جنيه`;
        document.getElementById('totalStudents').textContent = uniqueStudents.toLocaleString('ar-EG');
        document.getElementById('paymentsThisMonth').textContent = paymentsThisMonth.toLocaleString('ar-EG');
        document.getElementById('bestMonth').textContent = bestMonth || '-';

        // تحديث قائمة آخر الدفعات
        this.updateRecentPayments();
    }

    // تحديث قائمة آخر الدفعات
    updateRecentPayments() {
        const recentPaymentsList = document.getElementById('recentPaymentsList');
        const recentPayments = this.payments
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, 5);

        if (recentPayments.length === 0) {
            recentPaymentsList.innerHTML = '<p class="no-data">لا توجد دفعات حتى الآن</p>';
            return;
        }

        recentPaymentsList.innerHTML = recentPayments.map(payment => `
            <div class="payment-item">
                <div class="payment-info">
                    <h4>${payment.studentName}</h4>
                    <p>${payment.groupName} - ${this.formatDate(payment.date)}</p>
                </div>
                <div class="payment-amount">${payment.amount.toLocaleString('ar-EG')} جنيه</div>
            </div>
        `).join('');
    }

    // عرض التقرير الشهري
    displayMonthlyReport() {
        this.filterPayments();
    }

    // فلترة الدفعات
    filterPayments() {
        const monthFilter = document.getElementById('monthFilter').value;
        const searchTerm = document.getElementById('searchInput').value.toLowerCase();
        
        let filteredPayments = this.payments;

        // فلترة حسب الشهر
        if (monthFilter) {
            filteredPayments = filteredPayments.filter(payment => {
                const paymentMonth = new Date(payment.date).toISOString().substring(0, 7);
                return paymentMonth === monthFilter;
            });
        }

        // فلترة حسب البحث
        if (searchTerm) {
            filteredPayments = filteredPayments.filter(payment => 
                payment.studentName.toLowerCase().includes(searchTerm) ||
                payment.groupName.toLowerCase().includes(searchTerm)
            );
        }

        this.displayPaymentsTable(filteredPayments);
        this.updateMonthlyTotal(filteredPayments);
    }

    // عرض جدول الدفعات
    displayPaymentsTable(payments) {
        const tableBody = document.getElementById('paymentsTableBody');
        
        if (payments.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="5" class="no-data">لا توجد دفعات لعرضها</td></tr>';
            return;
        }

        tableBody.innerHTML = payments.map(payment => `
            <tr>
                <td>${payment.studentName}</td>
                <td>${payment.groupName}</td>
                <td>${payment.amount.toLocaleString('ar-EG')} جنيه</td>
                <td>${this.formatDate(payment.date)}</td>
                <td>
                    <button class="action-btn edit-btn" onclick="app.editPayment('${payment.id}')">
                        <i class="fas fa-edit"></i> تعديل
                    </button>
                    <button class="action-btn delete-btn" onclick="app.deletePayment('${payment.id}')">
                        <i class="fas fa-trash"></i> حذف
                    </button>
                </td>
            </tr>
        `).join('');
    }

    // تحديث الإجمالي الشهري
    updateMonthlyTotal(payments) {
        const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
        document.getElementById('monthlyTotal').textContent = `${total.toLocaleString('ar-EG')} جنيه`;
    }

    // تعديل دفعة
    editPayment(paymentId) {
        const payment = this.payments.find(p => p.id === paymentId);
        if (!payment) return;

        // ملء النموذج بالبيانات الحالية
        document.getElementById('studentName').value = payment.studentName;
        document.getElementById('groupName').value = payment.groupName;
        document.getElementById('amount').value = payment.amount;
        document.getElementById('paymentDate').value = payment.date;

        // حذف الدفعة القديمة
        this.deletePayment(paymentId, false);

        // التنقل إلى صفحة الإضافة
        this.navigateToPage('add-payment');
        
        this.showToast('تم تحميل بيانات الدفعة للتعديل', 'success');
    }

    // حذف دفعة
    deletePayment(paymentId, showConfirm = true) {
        if (showConfirm && !confirm('هل أنت متأكد من حذف هذه الدفعة؟')) {
            return;
        }

        this.payments = this.payments.filter(p => p.id !== paymentId);
        this.saveData();
        
        if (showConfirm) {
            this.showToast('تم حذف الدفعة بنجاح', 'success');
        }
        
        // تحديث العرض
        this.filterPayments();
        this.updateDashboard();
    }

    // البحث المتقدم
    performAdvancedSearch() {
        const searchTerm = document.getElementById('advancedSearchInput').value.toLowerCase().trim();
        const resultsContainer = document.getElementById('searchResults');

        if (!searchTerm) {
            resultsContainer.innerHTML = '<p class="no-data">أدخل اسم الطالب للبحث عن تاريخ دفعاته</p>';
            return;
        }

        const studentPayments = this.payments.filter(payment => 
            payment.studentName.toLowerCase().includes(searchTerm)
        );

        if (studentPayments.length === 0) {
            resultsContainer.innerHTML = '<p class="no-data">لم يتم العثور على دفعات لهذا الطالب</p>';
            return;
        }

        const totalAmount = studentPayments.reduce((sum, payment) => sum + payment.amount, 0);
        
        resultsContainer.innerHTML = `
            <h3>نتائج البحث عن: ${searchTerm}</h3>
            <p><strong>إجمالي المدفوعات:</strong> ${totalAmount.toLocaleString('ar-EG')} جنيه</p>
            <p><strong>عدد الدفعات:</strong> ${studentPayments.length}</p>
            <div class="search-results-list">
                ${studentPayments.map(payment => `
                    <div class="search-result-item">
                        <div>
                            <strong>${payment.groupName}</strong><br>
                            <small>${this.formatDate(payment.date)}</small>
                        </div>
                        <div class="payment-amount">${payment.amount.toLocaleString('ar-EG')} جنيه</div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    // تحديث الرسومات البيانية
    updateCharts() {
        this.createMonthlyChart();
        this.createGroupsChart();
    }

    // إنشاء رسم بياني شهري
    createMonthlyChart() {
        const ctx = document.getElementById('monthlyChart');
        if (!ctx) return;

        const monthlyTotals = this.getMonthlyTotals();
        const labels = Object.keys(monthlyTotals).map(month => this.formatMonthYear(month));
        const data = Object.values(monthlyTotals);

        if (this.charts.monthly) {
            this.charts.monthly.destroy();
        }

        this.charts.monthly = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'الدخل الشهري (جنيه)',
                    data: data,
                    borderColor: '#ffd700',
                    backgroundColor: 'rgba(255, 215, 0, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        labels: {
                            font: {
                                family: 'Cairo'
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            font: {
                                family: 'Cairo'
                            },
                            callback: function(value) {
                                return value.toLocaleString('ar-EG') + ' جنيه';
                            }
                        }
                    },
                    x: {
                        ticks: {
                            font: {
                                family: 'Cairo'
                            }
                        }
                    }
                }
            }
        });
    }

    // إنشاء رسم بياني للمجموعات
    createGroupsChart() {
        const ctx = document.getElementById('groupsChart');
        if (!ctx) return;

        const groupTotals = this.getGroupTotals();
        const labels = Object.keys(groupTotals);
        const data = Object.values(groupTotals);
        const colors = this.generateColors(labels.length);

        if (this.charts.groups) {
            this.charts.groups.destroy();
        }

        this.charts.groups = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: {
                                family: 'Cairo'
                            },
                            padding: 20
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return context.label + ': ' + context.parsed.toLocaleString('ar-EG') + ' جنيه';
                            }
                        }
                    }
                }
            }
        });
    }

    // تصدير البيانات الشهرية
    exportMonthlyData() {
        const selectedMonth = document.getElementById('exportMonthSelect').value;
        if (!selectedMonth) {
            this.showToast('يرجى اختيار الشهر أولاً', 'error');
            return;
        }

        const monthlyPayments = this.payments.filter(payment => {
            const paymentMonth = new Date(payment.date).toISOString().substring(0, 7);
            return paymentMonth === selectedMonth;
        });

        this.exportToExcel(monthlyPayments, `كشف_${this.formatMonthYear(selectedMonth)}`);
    }

    // تصدير جميع البيانات
    exportAllData() {
        this.exportToExcel(this.payments, 'جميع_البيانات');
    }

    // تصدير إلى Excel
    exportToExcel(data, filename) {
        if (data.length === 0) {
            this.showToast('لا توجد بيانات للتصدير', 'error');
            return;
        }

        const worksheet = XLSX.utils.json_to_sheet(data.map(payment => ({
            'اسم الطالب': payment.studentName,
            'المجموعة': payment.groupName,
            'المبلغ': payment.amount,
            'التاريخ': this.formatDate(payment.date)
        })));

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'البيانات');
        
        XLSX.writeFile(workbook, `${filename}.xlsx`);
        this.showToast('تم تصدير البيانات بنجاح', 'success');
    }

    // إنشاء تقرير PDF
    generatePdfReport() {
        const selectedMonth = document.getElementById('pdfMonthSelect').value;
        if (!selectedMonth) {
            this.showToast('يرجى اختيار الشهر أولاً', 'error');
            return;
        }

        const monthlyPayments = this.payments.filter(payment => {
            const paymentMonth = new Date(payment.date).toISOString().substring(0, 7);
            return paymentMonth === selectedMonth;
        });

        if (monthlyPayments.length === 0) {
            this.showToast('لا توجد بيانات لهذا الشهر', 'error');
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        // إعداد الخط العربي (يحتاج إلى خط عربي مدعوم)
        doc.setFont('helvetica');
        doc.setFontSize(20);
        
        const total = monthlyPayments.reduce((sum, payment) => sum + payment.amount, 0);
        const monthName = this.formatMonthYear(selectedMonth);
        
        // العنوان
        doc.text('تقرير المرتب الشهري', 105, 30, { align: 'center' });
        doc.text(`مستر إسلام - ${monthName}`, 105, 45, { align: 'center' });
        
        // الإحصائيات
        doc.setFontSize(14);
        doc.text(`إجمالي الشهر: ${total.toLocaleString('ar-EG')} جنيه`, 20, 70);
        doc.text(`عدد الدفعات: ${monthlyPayments.length}`, 20, 85);
        
        // جدول البيانات
        let yPosition = 110;
        doc.setFontSize(12);
        doc.text('اسم الطالب', 20, yPosition);
        doc.text('المجموعة', 70, yPosition);
        doc.text('المبلغ', 120, yPosition);
        doc.text('التاريخ', 160, yPosition);
        
        yPosition += 10;
        monthlyPayments.forEach(payment => {
            if (yPosition > 270) {
                doc.addPage();
                yPosition = 30;
            }
            
            doc.text(payment.studentName, 20, yPosition);
            doc.text(payment.groupName, 70, yPosition);
            doc.text(`${payment.amount} جنيه`, 120, yPosition);
            doc.text(this.formatDate(payment.date), 160, yPosition);
            yPosition += 15;
        });
        
        doc.save(`تقرير_${monthName}.pdf`);
        this.showToast('تم إنشاء التقرير بنجاح', 'success');
    }

    // Guest Code Management
    generateGuestCode(event) {
        event.preventDefault();
        
        if (authManager.isGuest) {
            this.showToast('غير مسموح للضيوف بإنشاء أكواد', 'error');
            return;
        }
        
        const description = document.getElementById('codeDescription').value || 'بدون وصف';
        
        // Generate 4-digit code
        const code = Math.floor(1000 + Math.random() * 9000).toString();
        
        // Get current user
        const users = JSON.parse(localStorage.getItem('users') || '[]');
        const userIndex = users.findIndex(u => u.id === authManager.currentUser.id);
        
        if (userIndex !== -1) {
            if (!users[userIndex].guestCodes) {
                users[userIndex].guestCodes = [];
            }
            
            // Check if code already exists
            const allCodes = users.flatMap(u => u.guestCodes || []).map(gc => gc.code);
            if (allCodes.includes(code)) {
                // Regenerate if duplicate (very rare)
                return this.generateGuestCode(event);
            }
            
            users[userIndex].guestCodes.push({
                code,
                description,
                createdAt: new Date().toISOString()
            });
            
            localStorage.setItem('users', JSON.stringify(users));
            authManager.currentUser = users[userIndex];
            localStorage.setItem('currentUser', JSON.stringify(users[userIndex]));
            
            this.showToast(`تم إنشاء الكود: ${code}`);
            document.getElementById('codeDescription').value = '';
            this.loadGuestCodes();
        }
    }
    
    loadGuestCodes() {
        if (authManager.isGuest) return;
        
        const guestCodesList = document.getElementById('guestCodesList');
        if (!guestCodesList) return;
        
        const guestCodes = authManager.currentUser.guestCodes || [];
        
        if (guestCodes.length === 0) {
            guestCodesList.innerHTML = '<div class="empty-codes">لا توجد أكواد ضيوف حالياً</div>';
            return;
        }
        
        guestCodesList.innerHTML = guestCodes.map(gc => `
            <div class="guest-code-item">
                <div class="guest-code-info">
                    <div class="guest-code-number">${gc.code}</div>
                    <div class="guest-code-description">${gc.description}</div>
                </div>
                <div class="guest-code-actions">
                    <button class="btn btn-danger btn-small" onclick="app.deleteGuestCode('${gc.code}')">
                        حذف
                    </button>
                </div>
            </div>
        `).join('');
    }
    
    deleteGuestCode(code) {
        if (authManager.isGuest) {
            this.showToast('غير مسموح للضيوف بحذف الأكواد', 'error');
            return;
        }
        
        if (confirm('هل أنت متأكد من حذف هذا الكود؟')) {
            const users = JSON.parse(localStorage.getItem('users') || '[]');
            const userIndex = users.findIndex(u => u.id === authManager.currentUser.id);
            
            if (userIndex !== -1) {
                users[userIndex].guestCodes = users[userIndex].guestCodes.filter(gc => gc.code !== code);
                
                localStorage.setItem('users', JSON.stringify(users));
                authManager.currentUser = users[userIndex];
                localStorage.setItem('currentUser', JSON.stringify(users[userIndex]));
                
                this.showToast('تم حذف الكود');
                this.loadGuestCodes();
            }
        }
    }

    // الحصول على الإجماليات الشهرية
    getMonthlyTotals() {
        const monthlyTotals = {};
        
        this.payments.forEach(payment => {
            const monthKey = new Date(payment.date).toISOString().substring(0, 7);
            monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + payment.amount;
        });
        
        return monthlyTotals;
    }

    // الحصول على إجماليات المجموعات
    getGroupTotals() {
        const groupTotals = {};
        
        this.payments.forEach(payment => {
            groupTotals[payment.groupName] = (groupTotals[payment.groupName] || 0) + payment.amount;
        });
        
        return groupTotals;
    }

    // الحصول على أفضل شهر
    getBestMonth(monthlyTotals) {
        let bestMonth = null;
        let maxAmount = 0;
        
        Object.entries(monthlyTotals).forEach(([month, amount]) => {
            if (amount > maxAmount) {
                maxAmount = amount;
                bestMonth = month;
            }
        });
        
        return bestMonth ? this.formatMonthYear(bestMonth) : null;
    }

    // ملء فلاتر الشهور
    populateMonthFilters() {
        const months = [...new Set(this.payments.map(payment => 
            new Date(payment.date).toISOString().substring(0, 7)
        ))].sort().reverse();

        const monthSelects = [
            document.getElementById('monthFilter'),
            document.getElementById('exportMonthSelect'),
            document.getElementById('pdfMonthSelect')
        ];

        monthSelects.forEach(select => {
            if (select) {
                const currentOptions = select.innerHTML;
                select.innerHTML = currentOptions + months.map(month => 
                    `<option value="${month}">${this.formatMonthYear(month)}</option>`
                ).join('');
            }
        });
    }

    // تعيين التاريخ الحالي
    setCurrentDate() {
        const today = new Date().toISOString().split('T')[0];
        const dateInput = document.getElementById('paymentDate');
        if (dateInput) {
            dateInput.value = today;
        }
    }

    // تنسيق التاريخ
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('ar-EG', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    }

    // تنسيق الشهر والسنة
    formatMonthYear(monthString) {
        const [year, month] = monthString.split('-');
        const date = new Date(year, month - 1);
        return date.toLocaleDateString('ar-EG', {
            year: 'numeric',
            month: 'long'
        });
    }

    // توليد ألوان للرسوم البيانية
    generateColors(count) {
        const colors = [
            '#1a237e', '#283593', '#3949ab', '#3f51b5', '#5c6bc0',
            '#ffd700', '#ffb300', '#ff8f00', '#ff6f00', '#e65100'
        ];
        
        const result = [];
        for (let i = 0; i < count; i++) {
            result.push(colors[i % colors.length]);
        }
        
        return result;
    }

    // حفظ البيانات
    saveData() {
        localStorage.setItem('payments', JSON.stringify(this.payments));
        this.populateMonthFilters();
    }

    // إظهار رسالة التنبيه
    showToast(message, type = 'success') {
        const toast = document.getElementById('toast');
        const toastMessage = toast.querySelector('.toast-message');
        const toastIcon = toast.querySelector('.toast-icon');
        
        toastMessage.textContent = message;
        toast.className = `toast ${type}`;
        
        if (type === 'success') {
            toastIcon.className = 'toast-icon fas fa-check-circle';
        } else {
            toastIcon.className = 'toast-icon fas fa-exclamation-circle';
        }
        
        toast.classList.add('show');
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
}

// Authentication Manager
class AuthManager {
    constructor() {
        this.currentUser = null;
        this.isGuest = false;
        this.guestCode = null;
    }

    init() {
        // Check if user is already logged in
        const savedUser = localStorage.getItem('currentUser');
        const savedGuest = localStorage.getItem('guestSession');
        
        if (savedUser) {
            this.currentUser = JSON.parse(savedUser);
            this.showMainApp();
        } else if (savedGuest) {
            const guestData = JSON.parse(savedGuest);
            this.isGuest = true;
            this.guestCode = guestData.code;
            this.showMainApp(true);
        } else {
            this.showAuthScreen();
        }
    }

    showAuthScreen() {
        document.getElementById('authScreen').style.display = 'flex';
        document.getElementById('mainApp').style.display = 'none';
    }

    showMainApp(isGuest = false) {
        document.getElementById('authScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';
        
        if (isGuest) {
            this.setupGuestView();
        } else {
            this.setupUserView();
        }
        
        // Initialize the main app
        if (!window.app) {
            window.app = new AccountingApp();
            app.init();
        }
    }

    setupGuestView() {
        // Hide guest management link and other admin features
        const adminPages = ['add-payment', 'guest-management', 'export', 'advanced-search'];
        adminPages.forEach(pageId => {
            const menuItem = document.querySelector(`[data-page="${pageId}"]`);
            if (menuItem) menuItem.style.display = 'none';
        });
        
        // Show guest indicator
        document.getElementById('userWelcome').innerHTML = `<div class="guest-view"><h3>وضع الضيف</h3><p>كود: ${this.guestCode}</p></div>`;
        
        // Redirect to statistics page and modify it for guest view
        setTimeout(() => {
            this.showPage('statistics');
            this.setupGuestStatisticsView();
        }, 100);
    }
    
    setupGuestStatisticsView() {
        const statisticsPage = document.getElementById('statistics');
        if (!statisticsPage) return;
        
        // Create guest-specific statistics view
        statisticsPage.innerHTML = `
            <div class="page-header">
                <h2>الإحصائيات الشهرية</h2>
                <div class="guest-month-selector">
                    <label>اختر الشهر:</label>
                    <select id="guestMonthSelect" onchange="app.loadGuestMonthStats()">
                        <option value="">-- اختر الشهر --</option>
                    </select>
                </div>
            </div>
            
            <div id="guestStatsContent" class="guest-stats-content">
                <div class="guest-welcome-message">
                    <h3>مرحباً بك في نظام الإحصائيات</h3>
                    <p>يمكنك الاطلاع على إجمالي الإحصائيات الشهرية من خلال اختيار الشهر من القائمة أعلاه</p>
                </div>
            </div>
        `;
        
        this.populateGuestMonthSelector();
    }
    
    populateGuestMonthSelector() {
        const select = document.getElementById('guestMonthSelect');
        if (!select) return;
        
        const payments = JSON.parse(localStorage.getItem('payments') || '[]');
        const months = [...new Set(payments.map(p => p.date.substring(0, 7)))].sort().reverse();
        
        months.forEach(month => {
            const option = document.createElement('option');
            option.value = month;
            const [year, monthNum] = month.split('-');
            const monthNames = [
                'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
                'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
            ];
            option.textContent = `${monthNames[parseInt(monthNum) - 1]} ${year}`;
            select.appendChild(option);
        });
    }
    
    loadGuestMonthStats() {
        const selectedMonth = document.getElementById('guestMonthSelect').value;
        const statsContent = document.getElementById('guestStatsContent');
        
        if (!selectedMonth) {
            statsContent.innerHTML = `
                <div class="guest-welcome-message">
                    <h3>مرحباً بك في نظام الإحصائيات</h3>
                    <p>يمكنك الاطلاع على إجمالي الإحصائيات الشهرية من خلال اختيار الشهر من القائمة أعلاه</p>
                </div>
            `;
            return;
        }
        
        const payments = JSON.parse(localStorage.getItem('payments') || '[]');
        const monthPayments = payments.filter(p => p.date.startsWith(selectedMonth));
        const totalAmount = monthPayments.reduce((sum, p) => sum + p.amount, 0);
        const totalStudents = new Set(monthPayments.map(p => p.studentName)).size;
        
        const [year, monthNum] = selectedMonth.split('-');
        const monthNames = [
            'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
            'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
        ];
        const monthName = `${monthNames[parseInt(monthNum) - 1]} ${year}`;
        
        statsContent.innerHTML = `
            <div class="guest-month-stats">
                <h3>إحصائيات شهر ${monthName}</h3>
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-icon">💰</div>
                        <div class="stat-info">
                            <h4>إجمالي الدخل</h4>
                            <p class="stat-value">${totalAmount.toLocaleString()} جنيه</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">👥</div>
                        <div class="stat-info">
                            <h4>عدد الطلاب</h4>
                            <p class="stat-value">${totalStudents} طالب</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">📊</div>
                        <div class="stat-info">
                            <h4>عدد المدفوعات</h4>
                            <p class="stat-value">${monthPayments.length} مدفوعة</p>
                        </div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-icon">📈</div>
                        <div class="stat-info">
                            <h4>متوسط الدفع</h4>
                            <p class="stat-value">${monthPayments.length > 0 ? Math.round(totalAmount / monthPayments.length) : 0} جنيه</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    setupUserView() {
        document.getElementById('userWelcome').textContent = `مرحباً، ${this.currentUser.fullName}`;
        
        // Show all features for registered users
        const allMenuItems = document.querySelectorAll('.menu-item');
        allMenuItems.forEach(item => item.style.display = 'flex');
    }

    showLogin() {
        document.getElementById('loginForm').style.display = 'block';
        document.getElementById('registerForm').style.display = 'none';
        document.getElementById('guestForm').style.display = 'none';
    }

    showRegister() {
        document.getElementById('loginForm').style.display = 'none';
        document.getElementById('registerForm').style.display = 'block';
        document.getElementById('guestForm').style.display = 'none';
    }

    showGuestLogin() {
        document.getElementById('loginForm').style.display = 'none';
        document.getElementById('registerForm').style.display = 'none';
        document.getElementById('guestForm').style.display = 'block';
    }

    register(event) {
        event.preventDefault();
        
        const fullName = document.getElementById('registerFullName').value;
        const username = document.getElementById('registerUsername').value;
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('registerConfirmPassword').value;
        
        if (password !== confirmPassword) {
            this.showToast('كلمات المرور غير متطابقة', 'error');
            return;
        }
        
        // Check if username already exists
        const users = JSON.parse(localStorage.getItem('users') || '[]');
        if (users.find(user => user.username === username)) {
            this.showToast('اسم المستخدم موجود بالفعل', 'error');
            return;
        }
        
        // Create new user
        const newUser = {
            id: Date.now().toString(),
            fullName,
            username,
            password, // In real app, this should be hashed
            createdAt: new Date().toISOString(),
            guestCodes: []
        };
        
        users.push(newUser);
        localStorage.setItem('users', JSON.stringify(users));
        
        this.showToast('تم إنشاء الحساب بنجاح');
        this.showLogin();
    }

    login(event) {
        event.preventDefault();
        
        const username = document.getElementById('loginUsername').value;
        const password = document.getElementById('loginPassword').value;
        
        const users = JSON.parse(localStorage.getItem('users') || '[]');
        const user = users.find(u => u.username === username && u.password === password);
        
        if (user) {
            this.currentUser = user;
            localStorage.setItem('currentUser', JSON.stringify(user));
            this.showMainApp();
            this.showToast('مرحباً بك!');
        } else {
            this.showToast('اسم المستخدم أو كلمة المرور غير صحيحة', 'error');
        }
    }

    guestLogin(event) {
        event.preventDefault();
        
        const code = document.getElementById('guestCode').value;
        
        // Validate guest code
        const users = JSON.parse(localStorage.getItem('users') || '[]');
        let validCode = false;
        
        for (let user of users) {
            if (user.guestCodes && user.guestCodes.find(gc => gc.code === code)) {
                validCode = true;
                break;
            }
        }
        
        if (validCode) {
            this.isGuest = true;
            this.guestCode = code;
            localStorage.setItem('guestSession', JSON.stringify({ code }));
            this.showMainApp(true);
            this.showToast('مرحباً بك كضيف!');
        } else {
            this.showToast('كود الضيف غير صحيح', 'error');
        }
    }

    logout() {
        this.currentUser = null;
        this.isGuest = false;
        this.guestCode = null;
        localStorage.removeItem('currentUser');
        localStorage.removeItem('guestSession');
        this.showAuthScreen();
        this.showToast('تم تسجيل الخروج');
    }

    showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => toast.classList.add('show'), 100);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => document.body.removeChild(toast), 300);
        }, 3000);
    }
}

// تشغيل التطبيق
let app;
document.addEventListener('DOMContentLoaded', () => {
    window.authManager = new AuthManager();
    authManager.init();
});

// إضافة دعم للسحب للتحديث على الهواتف
let startY = 0;
let pullDistance = 0;
const pullThreshold = 100;

document.addEventListener('touchstart', (e) => {
    startY = e.touches[0].clientY;
});

document.addEventListener('touchmove', (e) => {
    if (window.scrollY === 0) {
        pullDistance = e.touches[0].clientY - startY;
        if (pullDistance > 0 && pullDistance < pullThreshold) {
            e.preventDefault();
        }
    }
});

document.addEventListener('touchend', () => {
    if (pullDistance >= pullThreshold && window.scrollY === 0) {
        if (app) {
            app.updateDashboard();
            app.showToast('تم تحديث البيانات', 'success');
        }
    }
    pullDistance = 0;
});

// منع التكبير المزدوج على iOS
document.addEventListener('touchend', (e) => {
    const now = new Date().getTime();
    const timeSince = now - lastTouchEnd;
    
    if (timeSince < 300 && timeSince > 0) {
        e.preventDefault();
    }
    
    lastTouchEnd = now;
});

let lastTouchEnd = 0;

// دعم اختصارات لوحة المفاتيح
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
        switch(e.key) {
            case '1':
                e.preventDefault();
                app.navigateToPage('dashboard');
                break;
            case '2':
                e.preventDefault();
                app.navigateToPage('add-payment');
                break;
            case '3':
                e.preventDefault();
                app.navigateToPage('monthly-report');
                break;
            case '4':
                e.preventDefault();
                app.navigateToPage('statistics');
                break;
        }
    }
});