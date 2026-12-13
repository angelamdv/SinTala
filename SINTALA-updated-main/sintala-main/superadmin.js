(async () => {
  'use strict';

  // Hide the interface until the session is verified.
  document.body.style.visibility = 'hidden';
  const AUTH_URL = '../backend/public/auth.php';
  let authenticatedUser = null;
  try {
    const response = await fetch(
      `${AUTH_URL}?action=me`,
      {
        credentials: 'same-origin',
        cache: 'no-store'
      }
    );

    const result = await response.json();
    if (!response.ok || !result.success || !result.data) {
      sessionStorage.removeItem('sintalaRole');
      sessionStorage.removeItem('sintalaUser');
      window.location.replace('login.html');
      return;
    }

    authenticatedUser = result.data;
    // Only authenticated Super Admins may access this interface.
    if (authenticatedUser.role !== 'super_admin') {
      window.location.replace('index.html');
      return;
    }
    sessionStorage.setItem(
      'sintalaRole',
      authenticatedUser.role
    );

    sessionStorage.setItem(
      'sintalaUser',
      authenticatedUser.id
    );

  } catch (error) {
    console.error('Super Admin session verification failed:', error);
    sessionStorage.removeItem('sintalaRole');
    sessionStorage.removeItem('sintalaUser');
    window.location.replace('login.html');
    return;
  }

  document.body.style.visibility = '';

  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const content = $('#content'), modal = $('#modalBackdrop'), modalBody = $('#modalBody'), toastEl = $('#toast');
  let activeView = 'overview', toastTimer;
  
  let users = [];
  let students = [];
  let accountsLoading = true;
  let academicTab = 'subjects';
  let academicSubjects = [];
  let academicPrerequisites = [];
  
  let academicClasses = [];
  let managedAppointments = [];
let appointmentsLoading = false;
let appointmentsLoaded = false;
let appointmentsError = '';

let appointmentFilters = {
  search: '',
  status: '',
  date: '',
  faculty: '',
  mode: ''
};

  let academicGradeRecords = {
  assessments: [],
  students: []
};

let selectedGradeClass = '';
let gradeRecordsLoading = false;
let gradeRecordsError = '';

let gradeRecordFilters = {
  academicYear: '2026-2027',
  semester: '1st Semester',
  search: ''
};

  let academicEnrollments = [];
let selectedEnrollmentClass = '';
let enrollmentLoading = false;
let enrollmentError = '';

let enrollmentFilters = {
  academicYear: '2026-2027',
  semester: '1st Semester',
  search: ''
};

let classFilters = {
  search: '',
  academicYear: '2026-2027',
  semester: '1st Semester',
  faculty: ''
};

  let academicLoading = false;
  let academicLoaded = false;
  let academicError = '';

  async function curriculumRequest(action, payload = null) {
  const url = '../backend/public/curriculum.php';

  let response;

  if (payload === null) {
    response = await fetch(
      `${url}?action=${encodeURIComponent(action)}`,
      {
        credentials: 'same-origin',
        cache: 'no-store'
      }
    );
  } else {
    const csrfResponse = await fetch(
      '../backend/public/auth.php?action=csrf',
      {
        credentials: 'same-origin',
        cache: 'no-store'
      }
    );

    const csrfResult = await csrfResponse.json();

    if (!csrfResponse.ok || !csrfResult.success) {
      throw new Error('Unable to retrieve CSRF token.');
    }

    response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfResult.data.csrf_token
      },
      body: JSON.stringify({
        ...payload,
        action
      })
    });
  }

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to process the curriculum request.'
    );
  }

  return result.data;
}

async function loadManagedAppointments() {

  if (appointmentsLoading) return;

  appointmentsLoading = true;
  appointmentsError = '';

  render();

  try {

    const data = await curriculumRequest(
      'get-managed-appointments',
      {}
    );

    managedAppointments = Array.isArray(data)
      ? data
      : [];

    appointmentsLoaded = true;

  } catch (error) {

    appointmentsError = error.message;

    console.error(
      'Appointment records loading error:',
      error
    );

    toast(error.message);

  } finally {

    appointmentsLoading = false;

    render();

  }
}

function formatAppointmentDateTime(value) {

  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(date);
}

async function loadManagedGradeRecords(classId) {

  selectedGradeClass = classId;

  academicGradeRecords = {
    assessments: [],
    students: []
  };

  gradeRecordsError = '';
  gradeRecordFilters.search = '';
  gradeRecordsLoading = Boolean(classId);

  render();

  if (!classId) return;

  try {

    const data = await curriculumRequest(
      'get-managed-grade-records',
      {
        class_id: classId
      }
    );

    if (selectedGradeClass !== classId) return;

    academicGradeRecords = {
      assessments: data.assessments || [],
      students: data.students || []
    };

  } catch (error) {

    if (selectedGradeClass !== classId) return;

    gradeRecordsError = error.message;

    console.error(
      'Grade records loading error:',
      error
    );

    toast(error.message);

  } finally {

    if (selectedGradeClass === classId) {
      gradeRecordsLoading = false;
      render();
    }

  }
}

async function loadManagedEnrollments(classId) {

  selectedEnrollmentClass = classId;
  academicEnrollments = [];
  enrollmentError = '';

  if (!classId) {
    enrollmentLoading = false;
    render();
    return;
  }

  enrollmentLoading = true;

  render();

  try {

    const result = await curriculumRequest(
      'get-managed-enrollments',
      {
        class_id: classId
      }
    );

    if (selectedEnrollmentClass !== classId) return;

    academicEnrollments = result || [];

  } catch (error) {

    if (selectedEnrollmentClass !== classId) return;

    enrollmentError = error.message;

    toast(error.message);

  } finally {

    if (selectedEnrollmentClass === classId) {

      enrollmentLoading = false;

      render();

    }
  }
}

async function loadAcademicData() {
  if (academicLoading) return;

  academicLoading = true;
  academicError = '';

  render();

  try {
    const [subjects, prerequisites, classes] = await Promise.all([
  curriculumRequest('get-subjects'),
  curriculumRequest('get-prerequisites'),
  curriculumRequest('get-managed-classes')
]);

academicSubjects = subjects || [];
academicPrerequisites = prerequisites || [];
academicClasses = classes || [];

    academicLoaded = true;

  } catch (error) {
    academicError = error.message;
    toast(error.message);

  } finally {
    academicLoading = false;
    render();
  }
}

  async function superAdminRequest(action, payload = {}) {
  const csrfResponse = await fetch(
    '../backend/public/auth.php?action=csrf',
    {
      credentials: 'same-origin',
      cache: 'no-store'
    }
  );

  const csrfResult = await csrfResponse.json();

  if (!csrfResponse.ok || !csrfResult.success) {
    throw new Error('Unable to retrieve CSRF token.');
  }

  const response = await fetch(
    '../backend/public/auth.php',
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfResult.data.csrf_token
      },
      body: JSON.stringify({
        ...payload,
        action: action
      })
    }
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || 'Unable to process the request.'
    );
  }

  return result.data;
}

  async function loadSuperAdminAccounts() {
  try {
    const accounts = await superAdminRequest(
      'get-superadmin-accounts'
    );

    const facultyAccounts = accounts.faculty || [];
    const adminAccounts = accounts.admins || [];
    const studentAccounts = accounts.students || [];

    const formatStatus = status => {
      if (status === 'active') return 'Active';
      if (status === 'inactive') return 'Inactive';
      return 'Unknown';
    };

    const formatStudentName = student => {
      return [
        student.first_name,
        student.middle_name,
        student.last_name
      ].filter(Boolean).join(' ');
    };

    users = [
      {
        id: authenticatedUser.id,
        name: authenticatedUser.full_name || 'System Super Admin',
        email: authenticatedUser.email || '',
        role: 'Super Admin',
        status: 'Active'
      },

      ...(facultyAccounts || []).map(faculty => ({
        id: faculty.id,
        name: faculty.full_name || '',
        firstName: faculty.first_name || '',
        middleName: faculty.middle_name || '',
        lastName: faculty.last_name || '',
        email: faculty.email || '',
        department: faculty.department || '',
        role: 'Faculty',
        status: formatStatus(faculty.status)
      })),

      ...(adminAccounts || []).map(admin => ({
        id: admin.id,
        name: admin.full_name || '',
        firstName: admin.first_name || '',
        middleName: admin.middle_name || '',
        lastName: admin.last_name || '',
        email: admin.email || '',
        department: admin.department || '',
        role: 'Admin',
        status: formatStatus(admin.status)
      })),

      ...(studentAccounts || [])
        .filter(student => student.user_id)
        .map(student => ({
          id: student.user_id,
          studentId: student.id,
          studentNumber: student.student_number || '',
          name: formatStudentName(student),
          firstName: student.first_name || '',
          middleName: student.middle_name || '',
          lastName: student.last_name || '',
          email: student.email || '',
          role: 'Student',
          status: formatStatus(student.status)
        }))
    ];

    students = (studentAccounts || []).map(student => ({
      id: student.student_number || '',
      studentId: student.id,
      userId: student.user_id,
      name: formatStudentName(student),
      birthday: student.date_of_birth || '',
      program: student.program || '',
      yearLevel: student.year_level || ''
    }));

    console.log('Super Admin account records loaded:', {
      faculty: facultyAccounts?.length || 0,
      admins: adminAccounts?.length || 0,
      students: studentAccounts?.length || 0
    });

  } catch (error) {
    console.error('Account retrieval error:', error);

    toast(
      error.message || 'Unable to retrieve system accounts.'
    );

  } finally {
    accountsLoading = false;
    render();
  }
}

  const modules = ['Academic evaluation','Curriculum progress','Academic records','Assigned classes','Class record / grades','Student monitoring','Advising and support plans','Advising appointments','Notifications','Profile and settings'];
  const perms = [
    ['Create Student','Yes','Yes','No','No'],['Create Faculty','Yes','No','No','No'],['Promote Faculty','Yes','No','No','No'],['Demote Admin','Yes','No','No','No'],['Assign Student Number/Birthday','Yes','No','No','No'],['Manage grades','Yes','Yes','Yes*','No'],['Manage appointments','Yes','Yes','Yes*','No'],['Request appointments','No','No','No','Yes'],['Access all subjects/modules','Yes','Yes','Assigned subjects','Own records']
  ];
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn = (label,action,cls='btn btn-small btn-quiet') => `<button type="button" class="${cls}" data-action="${action}">${label}</button>`;
  function toast(msg){toastEl.textContent=msg;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),2600)}
  function head(title,sub,action=''){return `<div class="section-heading"><div><span class="eyebrow">SINTALA · SYSTEM ADMINISTRATION</span><h1>${title}</h1><p>${sub}</p></div>${action}</div>`}
  function stat(label,value,note,symbol){return `<article class="stat-block"><div class="sa-stat"><span class="sa-stat-icon">${symbol}</span><div><strong>${value}</strong><small>${label}</small></div></div><small>${note}</small></article>`}
  function render(){
    $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.view===activeView));
    if(activeView==='overview') content.innerHTML = `${head('Super Admin dashboard','Manage system accounts, role access, academic records, and administrative activities.')}
      <section class="sa-hero"><div class="sa-hero-copy"><span class="overline">SYSTEM CONTROL CENTER</span><h1>Good day, Super Admin.</h1><p>Oversee the SINTALA platform from one workspace. Create and manage accounts, assign academic identifiers, and monitor access across the system.</p></div><button class="btn btn-primary" data-action="create-student">＋ Create student account</button></section>
      <div class="stats-grid sa-stats">${stat('Total accounts',users.length,'Across all system roles','♙')}${stat('Administrators',users.filter(u=>u.role==='Admin').length,'Administrative accounts','⚙')}${stat('Faculty members',users.filter(u=>u.role==='Faculty').length,'Teaching accounts','♧')}${stat('Student accounts',users.filter(u=>u.role==='Student').length,'Learner accounts','▣')}</div>
      <div class="sa-section-grid"><section class="panel"><div class="panel-heading"><div><span class="eyebrow">ADMINISTRATIVE TOOLS</span><h2>Quick actions</h2><small>Common tasks available to the Super Admin.</small></div></div><div class="sa-quick-grid"><button class="sa-quick" data-action="create-student"><span class="sa-stat-icon">＋</span><span><b>Create student</b><small>Register a new student account</small></span></button><button class="sa-quick" data-action="create-faculty"><span class="sa-stat-icon">♙</span><span><b>Create faculty</b><small>Add a faculty account</small></span></button><button class="sa-quick" data-view="accounts"><span class="sa-stat-icon">⇧</span><span><b>Manage account roles</b><small>Promote faculty or demote admin</small></span></button><button class="sa-quick" data-action="assign-student"><span class="sa-stat-icon">#</span><span><b>Assign student details</b><small>Set student number and birthday</small></span></button><button class="sa-quick" data-view="academic"><span class="sa-stat-icon">▤</span><span><b>Academic access</b><small>View subjects and modules</small></span></button></div></section>
      <section class="panel"><div class="panel-heading"><div><span class="eyebrow">SYSTEM ACCESS</span><h2>Role overview</h2></div></div>${['Super Admin','Admin','Faculty','Student'].map(r=>`<div class="activity-line"><span class="avatar">${r==='Super Admin'?'SA':r[0]}</span><div><strong>${r}</strong><p>${users.filter(u=>u.role===r).length} account(s) · ${r==='Super Admin'?'Full system control':r==='Admin'?'Administrative operations':r==='Faculty'?'Assigned academic tasks':'Personal academic records'}</p></div></div>`).join('')}<div class="sa-note" style="margin-top:16px">Faculty grade and appointment permissions are limited to assigned classes and advising responsibilities.</div></section></div>
      <section class="panel"><div class="panel-heading"><div><span class="eyebrow">RECENT ACCOUNTS</span><h2>Account directory</h2></div><button class="text-button" data-view="accounts">View all accounts →</button></div>${accountTable(users.slice(0,4))}</section>`;
    else if(activeView==='accounts') content.innerHTML=accountPage();
    else if(activeView==='academic') content.innerHTML=academicPage();
    else if(activeView==='appointments') content.innerHTML=appointmentsPage();
  }
  
  function accountTable(rows) {

  return `
    <div class="table-wrap">
      <table class="data-table">

        <thead>
          <tr>
            <th>Account</th>
            <th>Account ID</th>
            <th>Role</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${rows.map(u => `
            <tr>

              <td>
                <b>${esc(u.name)}</b>
                <span class="table-sub">
                  ${esc(u.email)}
                </span>
              </td>

              <td>${esc(u.id)}</td>

              <td>
                <span class="sa-role">
                  ${esc(u.role)}
                </span>
              </td>

              <td>
                <span class="pill ${u.status === 'Active' ? 'success' : 'inactive'}">
                  ${esc(u.status)}
                </span>
              </td>

              <td>
                <div class="sa-actions">

                  ${u.role === 'Faculty' && u.status === 'Active' ? `
                    <button
                      data-action="promote"
                      data-id="${esc(u.id)}">
                      Promote to Admin
                    </button>
                  ` : ''}

                  ${u.role === 'Admin' && u.status === 'Active' ? `
                    <button
                      data-action="demote"
                      data-id="${esc(u.id)}">
                      Demote
                    </button>
                  ` : ''}

                  ${u.role !== 'Super Admin' ? `

                    <button
                      data-action="edit-user"
                      data-id="${esc(u.id)}">
                      Edit
                    </button>

                    <button
                      data-action="reset-password"
                      data-id="${esc(u.id)}">
                      Reset Password
                    </button>

                    ${u.status === 'Active' ? `
                      <button
                        data-action="deactivate-user"
                        data-id="${esc(u.id)}">
                        Deactivate
                      </button>
                    ` : ''}

                    ${u.status === 'Inactive' ? `
                      <button
                        data-action="activate-user"
                        data-id="${esc(u.id)}">
                        Activate
                      </button>
                    ` : ''}

                  ` : ''}

                </div>
              </td>

            </tr>
          `).join('') || `
            <tr>
              <td colspan="5" class="sa-empty">
                No accounts found.
              </td>
            </tr>
          `}

        </tbody>

      </table>
    </div>
  `;
}
  
  function accountPage(){return `${head('Account management','Create user accounts and manage role assignments.',`<div class="sa-inline-actions"><button class="btn btn-small btn-quiet" data-action="create-faculty">＋ Faculty</button><button class="btn btn-small btn-primary" data-action="create-student">＋ Create student</button></div>`)}<section class="panel"><div class="panel-heading"><div><h2>All system accounts</h2><small>Super Admin has full control over account creation and role changes.</small></div><span class="pill info">${users.length} accounts</span></div><div class="sa-table-tools"><input id="accountSearch" type="search" placeholder="Search name, email, or ID..."><select id="roleFilter"><option value="all">All roles</option><option>Super Admin</option><option>Admin</option><option>Faculty</option><option>Student</option></select></div><div id="accountTable">${accountTable(users)}</div></section><section class="panel"><div class="panel-heading"><div><h2>Student identification</h2><small>Assign or update student number and birthday information.</small></div><button class="btn btn-small btn-primary" data-action="assign-student">Assign student details</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Student</th><th>Student number</th><th>Birthday</th><th>Program</th><th></th></tr></thead><tbody>${students.map(s=>`<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.id)}</td><td>${esc(s.birthday||'Not assigned')}</td><td>${esc(s.program||'—')}</td><td><button class="text-button" data-action="edit-student" data-id="${esc(s.studentId)}">Edit details</button></td></tr>`).join('')}</tbody></table></div></section>`}

  function academicPage() {
  const tabs = [
    ['subjects', 'Subjects'],
    ['prerequisites', 'Prerequisites'],
    ['classes', 'Classes'],
    ['enrollments', 'Enrollments'],
    ['grades', 'Grade Records']
  ];

  return `
    ${head(
      'Academic Management',
      'Manage curriculum and academic records across SINTALA.'
    )}

    <section class="panel">
      <div class="sa-inline-actions"
           style="display:flex; flex-wrap:wrap; gap:8px;">

        ${tabs.map(([id, label]) => `
          <button
            type="button"
            class="btn btn-small ${
              academicTab === id
                ? 'btn-primary'
                : 'btn-quiet'
            }"
            data-academic-tab="${id}">
            ${label}
          </button>
        `).join('')}

      </div>
    </section>

    ${academicLoading
      ? `<section class="panel">
           <p>Loading academic records...</p>
         </section>`
      : academicError
        ? `<section class="panel">
             <p>${esc(academicError)}</p>
             <button class="btn btn-small btn-primary"
                     data-action="reload-academic">
               Try again
             </button>
           </section>`
        : academicTab === 'subjects'
  ? subjectManagementPage()
  : academicTab === 'prerequisites'
  ? prerequisiteManagementPage()
  : academicTab === 'classes'
  ? classManagementPage()
  : academicTab === 'enrollments'
    ? enrollmentManagementPage()
    : academicTab === 'grades'
  ? gradeRecordsPage()
    : `<section class="panel">
         <p>This section is not yet connected.</p>
       </section>`
    }
  `;
}

function refreshManagedClassTable() {

  const filteredClasses = getFilteredClasses();

  const table = document.getElementById(
    'managedClassTable'
  );

  const count = document.getElementById(
    'classResultCount'
  );

  if (table) {
    table.innerHTML = managedClassTable(filteredClasses);
  }

  if (count) {
    count.textContent =
      `${filteredClasses.length} of ${academicClasses.length} classes`;
  }
}

function getFilteredClasses() {

  const query = classFilters.search.trim().toLowerCase();

  return academicClasses.filter(item => {

    const faculty = users.find(
      user => user.id === item.teacher_id
    );

    const matchesYear =
      !classFilters.academicYear ||
      item.academic_year === classFilters.academicYear;

    const matchesSemester =
      !classFilters.semester ||
      item.semester === classFilters.semester;

    const matchesFaculty =
      !classFilters.faculty ||
      (
        classFilters.faculty === 'unassigned'
          ? !item.teacher_id
          : item.teacher_id === classFilters.faculty
      );

    const matchesSearch = [
      item.subjects?.subject_code,
      item.subjects?.subject_name,
      item.section,
      faculty?.name,
      item.academic_year,
      item.semester,
      item.schedule,
      item.room
    ].some(value =>
      String(value || '').toLowerCase().includes(query)
    );

    return (
      matchesYear &&
      matchesSemester &&
      matchesFaculty &&
      matchesSearch
    );

  });
}

function updateEnrollmentSelectionCount() {

  const form = document.getElementById(
    'enrollStudentsForm'
  );

  if (!form) return;

  const selected = form.querySelectorAll(
    'input[name="student_ids"]:checked'
  );

  const count = document.getElementById(
    'selectedEnrollmentCount'
  );

  if (count) {
    count.textContent = `${selected.length} selected`;
  }

  const visibleCheckboxes = [
    ...form.querySelectorAll('.enrollment-student-option')
  ]
    .filter(option => option.style.display !== 'none')
    .map(option => option.querySelector('input'));

  const selectAll = document.getElementById(
    'selectAllEnrollmentStudents'
  );

  if (selectAll) {

    const checkedCount = visibleCheckboxes.filter(
      checkbox => checkbox.checked
    ).length;

    selectAll.checked =
      visibleCheckboxes.length > 0 &&
      checkedCount === visibleCheckboxes.length;

    selectAll.indeterminate =
      checkedCount > 0 &&
      checkedCount < visibleCheckboxes.length;

  }
}

function enrollmentStatusForm(id) {

  const enrollment = academicEnrollments.find(
    item => item.id === id
  );

  if (!enrollment) {
    toast('Enrollment record not found.');
    return;
  }

  const student = enrollment.students || {};

  const fullName = [
    student.first_name,
    student.middle_name,
    student.last_name
  ].filter(Boolean).join(' ');

  const statuses = [
    { value: 'enrolled', label: 'Enrolled' },
    { value: 'completed', label: 'Completed' },
    { value: 'dropped', label: 'Dropped' }
  ];

  openModal('Manage Enrollment Status', `

    <form
      id="enrollmentStatusForm"
      data-id="${esc(enrollment.id)}"
      data-current-status="${esc(enrollment.status)}">

      <p>
        <b>Student:</b>
        ${esc(fullName)}
      </p>

      <p>
        <b>Student Number:</b>
        ${esc(student.student_number || '—')}
      </p>

      <p>
        <b>Current Status:</b>
        ${esc(enrollment.status)}
      </p>

      <label>
        Enrollment Status

        <select name="status" required>

          ${statuses.map(status => `

            <option
              value="${status.value}"
              ${enrollment.status === status.value
                ? 'selected'
                : ''}>
              ${status.label}
            </option>

          `).join('')}

        </select>

      </label>

      <div class="sa-actions" style="margin-top:16px;">

        <button
          type="button"
          class="btn btn-quiet"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-primary">
          Save Changes
        </button>

      </div>

    </form>

  `);
}

function enrollStudentsForm() {

  const selectedClass = academicClasses.find(
    item => item.id === selectedEnrollmentClass
  );

  if (!selectedClass) {
    toast('Please select a class first.');
    return;
  }

  const existingStudentIds = new Set(
    academicEnrollments.map(item => item.student_id)
  );

  const eligibleStudents = students.filter(student => {

    const account = users.find(
      user => user.id === student.userId
    );

    return (
      student.studentId &&
      student.id &&
      account?.status === 'Active' &&
      !existingStudentIds.has(student.studentId)
    );

  }).sort((a, b) => a.name.localeCompare(b.name));

  openModal('Enroll Students', `

    <form
      id="enrollStudentsForm"
      data-class-id="${esc(selectedClass.id)}">

      <p>
        <b>Class:</b>
        ${esc(selectedClass.subjects?.subject_code || '')}
        - ${esc(selectedClass.subjects?.subject_name || '')}
      </p>

      <p>
        <b>Section:</b>
        ${esc(selectedClass.section)}
      </p>

      <p>
        <b>Academic Period:</b>
        ${esc(selectedClass.academic_year)}
        · ${esc(selectedClass.semester)}
      </p>

      <input
        id="enrollStudentSearch"
        type="search"
        placeholder="Search by name or student number..."
        style="width:100%; margin:12px 0;"
      >

      <div style="margin:10px 0;">

        <label>
          <input
            type="checkbox"
            id="selectAllEnrollmentStudents"
          >
          Select All Visible Students
        </label>

        <span
          id="selectedEnrollmentCount"
          style="float:right;">
          0 selected
        </span>

      </div>

      <div
        id="eligibleStudentList"
        style="max-height:300px;
               overflow-y:auto;
               border:1px solid #ddd;
               border-radius:8px;
               padding:10px;">

        ${eligibleStudents.length

          ? eligibleStudents.map(student => `

            <label
              class="enrollment-student-option"
              data-search="${esc(
                `${student.id} ${student.name} ${student.program || ''}`
                  .toLowerCase()
              )}"
              style="display:flex;
                     align-items:center;
                     gap:10px;
                     padding:10px;
                     border-bottom:1px solid #eee;">

              <input
                type="checkbox"
                name="student_ids"
                value="${esc(student.studentId)}"
              >

              <div>
                <b>${esc(student.name)}</b>

                <br>

                <small>
                  ${esc(student.id)}
                  · ${esc(student.program || '—')}
                </small>
              </div>

            </label>

          `).join('')

          : '<p>No eligible students available.</p>'

        }

      </div>

      <div class="sa-actions" style="margin-top:16px;">

        <button
          type="button"
          class="btn btn-quiet"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-primary"
          ${eligibleStudents.length ? '' : 'disabled'}>
          Enroll Selected Students
        </button>

      </div>

    </form>

  `);
}

function getFilteredGradeRecords() {

  const search = gradeRecordFilters.search
    .trim()
    .toLowerCase();

  return academicGradeRecords.students.filter(student => {

    const fullName = [
      student.first_name,
      student.middle_name,
      student.last_name
    ].filter(Boolean).join(' ');

    const searchableText = [
      student.student_number,
      fullName,
      student.program,
      student.year_level,
      student.standing,
      student.enrollment_status
    ].filter(Boolean).join(' ').toLowerCase();

    return !search || searchableText.includes(search);

  });
}

function managedGradeRecordsTable(rows) {

  const assessments = academicGradeRecords.assessments;

  const standingLabels = {
    satisfactory: 'Satisfactory',
    risk: 'At Risk',
    failed: 'Failed',
    incomplete: 'Incomplete'
  };

  const standingColors = {
    satisfactory: '#16794a',
    risk: '#a16207',
    failed: '#b91c1c',
    incomplete: '#64748b'
  };

  const assessmentHeaders = assessments.map(assessment => `
    <th>
      ${esc(assessment.assessment_name)}
      <br>
      <small>${Number(assessment.weight)}%</small>
    </th>
  `).join('');

  const tableRows = rows.map(student => {

    const fullName = [
      student.first_name,
      student.middle_name,
      student.last_name
    ].filter(Boolean).join(' ');

    const assessmentCells = assessments.map(assessment => {

      const grade = (student.grades || []).find(item =>
        item.assessment_id === assessment.id
      );

      if (!grade) {
        return '<td>—</td>';
      }

      return `
        <td>
          ${esc(Number(grade.score))}
          /
          ${esc(Number(grade.maximum_score))}
        </td>
      `;

    }).join('');

    const percentage =
      student.percentage !== null &&
      student.percentage !== undefined
        ? `${Number(student.percentage).toFixed(2)}%`
        : '—';

    const gradePoint =
      student.grade_point !== null &&
      student.grade_point !== undefined
        ? Number(student.grade_point).toFixed(2)
        : '—';

    const standing =
      standingLabels[student.standing] || 'Unknown';

    const standingColor =
      standingColors[student.standing] || '#64748b';

    return `
      <tr>

        <td>${esc(student.student_number || '—')}</td>

        <td>${esc(fullName)}</td>

        <td>${esc(student.enrollment_status || '—')}</td>

        ${assessmentCells}

        <td><strong>${percentage}</strong></td>

        <td><strong>${gradePoint}</strong></td>

        <td>
          <span style="color:${standingColor};font-weight:600;">
            ${esc(standing)}
          </span>
        </td>

      </tr>
    `;

  }).join('');

  return `
    <div style="overflow-x:auto;">

      <table style="min-width:850px;">

        <thead>
          <tr>
            <th>Student Number</th>
            <th>Student Name</th>
            <th>Enrollment Status</th>

            ${assessmentHeaders}

            <th>Final Percentage</th>
            <th>Grade Point</th>
            <th>Standing</th>
          </tr>
        </thead>

        <tbody>
          ${tableRows || `
            <tr>
              <td colspan="${assessments.length + 6}">
                No student grade records found.
              </td>
            </tr>
          `}
        </tbody>

      </table>

    </div>
  `;
}

function gradeRecordsPage() {

  const academicYears = [...new Set(
    academicClasses
      .map(item => item.academic_year)
      .filter(Boolean)
  )].sort().reverse();

  const semesters = [
    '1st Semester',
    '2nd Semester',
    'Summer'
  ];

  const availableClasses = academicClasses.filter(item =>
    item.academic_year === gradeRecordFilters.academicYear &&
    item.semester === gradeRecordFilters.semester
  );

  const selectedClass = academicClasses.find(item =>
    item.id === selectedGradeClass
  );

  const faculty = selectedClass
    ? users.find(user => user.id === selectedClass.teacher_id)
    : null;

  const filteredRecords = getFilteredGradeRecords();

  const totalWeight = academicGradeRecords.assessments.reduce(
    (sum, assessment) => sum + Number(assessment.weight),
    0
  );

  return `
    <section class="panel">

      <div style="margin-bottom:20px;">
        <h2>Grade Records</h2>
        <p>View student grades and academic performance.</p>
      </div>

      <div class="grade-record-filters">

        <label>
          Academic Year

          <select id="gradeRecordYearFilter">

            ${academicYears.map(year => `
              <option
                value="${esc(year)}"
                ${year === gradeRecordFilters.academicYear
                  ? 'selected' : ''}
              >
                ${esc(year)}
              </option>
            `).join('')}

          </select>
        </label>

        <label>
          Semester

          <select id="gradeRecordSemesterFilter">

            ${semesters.map(semester => `
              <option
                value="${esc(semester)}"
                ${semester === gradeRecordFilters.semester
                  ? 'selected' : ''}
              >
                ${esc(semester)}
              </option>
            `).join('')}

          </select>
        </label>

        <label>
          Class

          <select id="gradeRecordClassFilter">

            <option value="">Select Class</option>

            ${availableClasses.map(item => `
              <option
                value="${esc(item.id)}"
                ${item.id === selectedGradeClass
                  ? 'selected' : ''}
              >
                ${esc(item.subjects?.subject_code || '')}
                -
                ${esc(item.subjects?.subject_name || '')}
                (${esc(item.section)})
              </option>
            `).join('')}

          </select>
        </label>

      </div>

      ${selectedClass ? `

        <div style="
          border:1px solid #e2e8f0;
          border-radius:8px;
          padding:16px;
          margin-bottom:20px;
        ">

          <h3>
            ${esc(selectedClass.subjects?.subject_code || '')}
            -
            ${esc(selectedClass.subjects?.subject_name || '')}
          </h3>

          <p>Section: ${esc(selectedClass.section)}</p>

          <p>
            Faculty:
            ${esc(
              faculty?.name ||
              (selectedClass.teacher_id
                ? 'Faculty unavailable'
                : 'Unassigned')
            )}
          </p>

          <p>
            Academic Period:
            ${esc(selectedClass.academic_year)}
            ·
            ${esc(selectedClass.semester)}
          </p>

        </div>

      ` : ''}

      ${gradeRecordsLoading ? `

        <p>Loading grade records...</p>

      ` : gradeRecordsError ? `

        <p style="color:#b91c1c;">
          ${esc(gradeRecordsError)}
        </p>

      ` : !selectedClass ? `

        <p>Select a class to view its student grade records.</p>

      ` : `

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          flex-wrap:wrap;
          gap:12px;
          margin-bottom:16px;
        ">

          <input
            type="search"
            id="gradeRecordSearch"
            placeholder="Search students..."
            value="${esc(gradeRecordFilters.search)}"
            style="max-width:320px;"
          >

          <span id="gradeRecordResultCount">
            ${filteredRecords.length}
            of
            ${academicGradeRecords.students.length}
            students
          </span>

        </div>

        <p style="margin-bottom:12px;">
          Total Assessment Weight:
          <strong>${Number(totalWeight.toFixed(2))}%</strong>
        </p>

        ${Math.abs(totalWeight - 100) >= 0.0001 ? `

          <p style="color:#a16207;margin-bottom:16px;">
            Assessment weights must total 100%
            before final grades can be calculated.
          </p>

        ` : ''}

        <div id="managedGradeRecordsTable">

          ${managedGradeRecordsTable(filteredRecords)}

        </div>

        <p style="
          color:#64748b;
          font-size:12px;
          margin-top:16px;
        ">
          Grade records are read-only.
          Assessment scores and weights are managed
          by the assigned faculty member.
        </p>

      `}

    </section>
  `;
}

function enrollmentManagementPage() {

  const academicYears = [...new Set(
    academicClasses
      .map(item => item.academic_year)
      .filter(Boolean)
  )].sort().reverse();

  const yearOptions = academicYears.map(year => `
    <option
      value="${esc(year)}"
      ${enrollmentFilters.academicYear === year
        ? 'selected'
        : ''}>
      ${esc(year)}
    </option>
  `).join('');

  const semesters = [
    '1st Semester',
    '2nd Semester',
    'Summer'
  ];

  const semesterOptions = semesters.map(semester => `
    <option
      value="${esc(semester)}"
      ${enrollmentFilters.semester === semester
        ? 'selected'
        : ''}>
      ${esc(semester)}
    </option>
  `).join('');

  const availableClasses = academicClasses.filter(item =>
    item.academic_year === enrollmentFilters.academicYear &&
    item.semester === enrollmentFilters.semester
  );

  const classOptions = availableClasses.map(item => `
    <option
      value="${esc(item.id)}"
      ${selectedEnrollmentClass === item.id
        ? 'selected'
        : ''}>
      ${esc(item.subjects?.subject_code || '')}
      - ${esc(item.subjects?.subject_name || '')}
      (${esc(item.section)})
    </option>
  `).join('');

  const selectedClass = academicClasses.find(
    item => item.id === selectedEnrollmentClass
  );

  const faculty = users.find(
    user => user.id === selectedClass?.teacher_id
  );

  const canEnroll =
  selectedClass &&
  selectedClass.academic_year === '2026-2027' &&
  selectedClass.semester === '1st Semester' &&
  !enrollmentLoading &&
  !enrollmentError;

  return `
    <section class="panel">

      <div class="panel-heading">
  <div>
    <h2>Student Enrollment Management</h2>
    <small>
      View and manage student class enrollments.
    </small>
  </div>

  ${canEnroll ? `
    <button
      type="button"
      class="btn btn-small btn-primary"
      data-action="enroll-students">
      + Enroll Students
    </button>
  ` : ''}

</div>

      <div class="sa-form-grid">

        <label>
          Academic Year

          <select id="enrollmentYearFilter">
            ${yearOptions}
          </select>

        </label>

        <label>
          Semester

          <select id="enrollmentSemesterFilter">
            ${semesterOptions}
          </select>

        </label>

        <label class="full">
          Class

          <select id="enrollmentClassFilter">
            <option value="">Select class</option>
            ${classOptions}
          </select>

        </label>

      </div>

      ${selectedClass ? `

        <div style="margin:16px 0;">

          <b>Assigned Faculty:</b>
          ${esc(faculty?.name || 'Unassigned')}

          <br>

          <b>Schedule:</b>
          ${esc(selectedClass.schedule || 'Not specified')}

          <br>

          <b>Room:</b>
          ${esc(selectedClass.room || 'Not specified')}

        </div>

      ` : ''}

      ${enrollmentLoading

        ? '<p>Loading student enrollments...</p>'

        : enrollmentError

          ? `<p>${esc(enrollmentError)}</p>`

          : !selectedEnrollmentClass

            ? '<p>Select a class to view its students.</p>'

            : `

              <div class="sa-table-tools">

                <input
                  id="enrollmentSearch"
                  type="search"
                  placeholder="Search students..."
                  value="${esc(enrollmentFilters.search)}"
                >

                <span class="pill info">
                  ${academicEnrollments.length} enrollment records
                </span>

              </div>

              <div id="managedEnrollmentTable">
                ${managedEnrollmentTable(
                  getFilteredEnrollments()
                )}
              </div>

            `
      }

    </section>
  `;
}

function managedEnrollmentTable(rows) {

  return `
    <div class="table-wrap">

      <table class="data-table">

        <thead>
          <tr>
            <th>Student Number</th>
            <th>Student Name</th>
            <th>Program</th>
            <th>Year Level</th>
            <th>Enrollment Date</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${rows.length

            ? rows.map(item => {

              const student = item.students || {};

              const fullName = [
                student.first_name,
                student.middle_name,
                student.last_name
              ].filter(Boolean).join(' ');

              const statusClass =
                item.status === 'enrolled'
                  ? 'success'
                  : item.status === 'completed'
                    ? 'info'
                    : 'inactive';

              const statusLabel =
                item.status === 'enrolled'
                  ? 'Enrolled'
                  : item.status === 'completed'
                    ? 'Completed'
                    : item.status === 'dropped'
                      ? 'Dropped'
                      : 'Unknown';

              return `
                <tr>

                  <td>
                    <b>
                      ${esc(student.student_number || '—')}
                    </b>
                  </td>

                  <td>${esc(fullName || '—')}</td>

                  <td>${esc(student.program || '—')}</td>

                  <td>${esc(student.year_level || '—')}</td>

                  <td>
                    ${esc(item.enrollment_date || '—')}
                  </td>

                  <td>
  <span class="pill ${statusClass}">
    ${esc(statusLabel)}
  </span>
</td>

<td>
  ${academicClasses.some(item =>
    item.id === selectedEnrollmentClass &&
    item.academic_year === '2026-2027' &&
    item.semester === '1st Semester'
  ) ? `
    <button
      type="button"
      class="btn btn-small btn-quiet"
      data-action="manage-enrollment-status"
      data-id="${esc(item.id)}">
      Manage Status
    </button>
  ` : 'Read only'}
</td>

                </tr>
              `;

            }).join('')

            : `<tr>
                 <td colspan="7">
                   No enrollment records found.
                 </td>
               </tr>`

          }

        </tbody>

      </table>

    </div>
  `;
}

function getFilteredEnrollments() {

  const query = enrollmentFilters.search
    .trim()
    .toLowerCase();

  return academicEnrollments.filter(item => {

    const student = item.students || {};

    const fullName = [
      student.first_name,
      student.middle_name,
      student.last_name
    ].filter(Boolean).join(' ');

    return [
      student.student_number,
      fullName,
      student.program,
      student.year_level,
      item.status
    ].some(value =>
      String(value || '')
        .toLowerCase()
        .includes(query)
    );

  });
}



function classManagementPage() {

  const academicYears = [...new Set(
    academicClasses
      .map(item => item.academic_year)
      .filter(Boolean)
  )].sort().reverse();

  const yearOptions = academicYears.map(year => `
    <option
      value="${esc(year)}"
      ${classFilters.academicYear === year ? 'selected' : ''}>
      ${esc(year)}
    </option>
  `).join('');

  const semesters = [
    '1st Semester',
    '2nd Semester',
    'Summer'
  ];

  const semesterOptions = semesters.map(semester => `
    <option
      value="${esc(semester)}"
      ${classFilters.semester === semester ? 'selected' : ''}>
      ${esc(semester)}
    </option>
  `).join('');

  const facultyOptions = users
    .filter(user =>
      ['Faculty', 'Admin'].includes(user.role) ||
      academicClasses.some(item => item.teacher_id === user.id)
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(user => `
      <option
        value="${esc(user.id)}"
        ${classFilters.faculty === user.id ? 'selected' : ''}>
        ${esc(user.name)}
        ${user.status === 'Inactive' ? ' (Inactive)' : ''}
      </option>
    `).join('');

  const filteredClasses = getFilteredClasses();

  return `
    <section class="panel">

      <div class="panel-heading">

        <div>
          <h2>Class Management</h2>
          <small>
            Manage registered classes and faculty assignments.
          </small>
        </div>

        <button
          type="button"
          class="btn btn-small btn-primary"
          data-action="create-class">
          + Create Class
        </button>

      </div>

      <div class="sa-table-tools"
           style="display:flex; flex-wrap:wrap; gap:12px;">

        <input
          id="classSearch"
          type="search"
          placeholder="Search classes..."
          value="${esc(classFilters.search)}"
        >

        <select id="classYearFilter">

          <option value="">
            All Academic Years
          </option>

          ${yearOptions}

        </select>

        <select id="classSemesterFilter">

          <option value="">
            All Semesters
          </option>

          ${semesterOptions}

        </select>

        <select id="classFacultyFilter">

          <option value="">
            All Faculty
          </option>

          <option
            value="unassigned"
            ${classFilters.faculty === 'unassigned'
              ? 'selected'
              : ''}>
            Unassigned
          </option>

          ${facultyOptions}

        </select>

        <button
          type="button"
          class="btn btn-small btn-quiet"
          data-action="clear-class-filters">
          Clear Filters
        </button>

      </div>

      <div style="margin:12px 0;">

        <span class="pill info" id="classResultCount">
          ${filteredClasses.length} of
          ${academicClasses.length} classes
        </span>

      </div>

      <div id="managedClassTable">
        ${managedClassTable(filteredClasses)}
      </div>

    </section>
  `;
}

function managedClassTable(rows) {

  return `
    <div class="table-wrap">
      <table class="data-table">

        <thead>
          <tr>
            <th>Subject Code</th>
            <th>Subject Name</th>
            <th>Section</th>
            <th>Faculty</th>
            <th>Academic Year</th>
            <th>Semester</th>
            <th>Schedule</th>
            <th>Room</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${rows.length
            ? rows.map(item => {

              const faculty = users.find(
                user => user.id === item.teacher_id
              );

              return `
                <tr>

                  <td>
                    <b>${esc(item.subjects?.subject_code || '—')}</b>
                  </td>

                  <td>
                    ${esc(item.subjects?.subject_name || '—')}
                  </td>

                  <td>${esc(item.section || '—')}</td>

                  <td>
                    ${esc(
                      faculty?.name ||
                      (item.teacher_id
                        ? 'Faculty unavailable'
                        : 'Unassigned')
                    )}
                  </td>

                  <td>${esc(item.academic_year || '—')}</td>

                  <td>${esc(item.semester || '—')}</td>

                  <td>${esc(item.schedule || '—')}</td>

                  <td>${esc(item.room || '—')}</td>
                  
                  <td>
  <button
    type="button"
    class="btn btn-small btn-quiet"
    data-action="edit-class"
    data-id="${esc(item.id)}">
    Edit
  </button>
</td>

                </tr>
              `;

            }).join('')
            : `<tr>
                 <td colspan="9">No classes found.</td>
               </tr>`
          }

        </tbody>

      </table>
    </div>
  `;
}

function prerequisiteManagementPage() {

  return `
    <section class="panel">

      <div class="panel-heading">
        <div>
          <h2>Prerequisite Management</h2>
          <small>Manage subject prerequisite relationships.</small>
        </div>

        <div class="sa-inline-actions">

          <span class="pill info">
            ${academicPrerequisites.length} prerequisites
          </span>

          <button
            type="button"
            class="btn btn-small btn-primary"
            data-action="add-prerequisite">
            + Add Prerequisite
          </button>

        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">

          <thead>
            <tr>
              <th>Subject</th>
              <th>Prerequisite Subject</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>

            ${academicPrerequisites.length
              ? academicPrerequisites.map(item => {

                const subject = academicSubjects.find(
                  s => s.id === item.subject_id
                );

                const prerequisite = academicSubjects.find(
                  s => s.id === item.prerequisite_subject_id
                );

                return `
                  <tr>

                    <td>
                      <b>${esc(subject?.subject_code || 'Unknown')}</b>
                      <br>
                      <small>${esc(subject?.subject_name || '')}</small>
                    </td>

                    <td>
                      <b>${esc(prerequisite?.subject_code || 'Unknown')}</b>
                      <br>
                      <small>${esc(prerequisite?.subject_name || '')}</small>
                    </td>

                    <td>
                      <button
                        type="button"
                        class="btn btn-small btn-quiet"
                        data-action="delete-prerequisite"
                        data-id="${esc(item.id)}">
                        Remove
                      </button>
                    </td>

                  </tr>
                `;

              }).join('')
              : `<tr>
                   <td colspan="3">
                     No prerequisites found.
                   </td>
                 </tr>`
            }

          </tbody>

        </table>
      </div>

    </section>
  `;
}

function subjectManagementPage() {
  return `
    <section class="panel">

      <div class="panel-heading">
        <div>
          <h2>Subject Management</h2>
          <small>View and manage registered subjects.</small>
        </div>

        <div class="sa-inline-actions">
  <span class="pill info">
    ${academicSubjects.length} subjects
  </span>

  <button
    type="button"
    class="btn btn-small btn-primary"
    data-action="create-subject">
    + Add Subject
  </button>
</div>
      </div>

      <div class="sa-table-tools">
        <input
          id="subjectSearch"
          type="search"
          placeholder="Search subjects..."
        >
      </div>

      <div id="subjectTable">
        ${subjectTable(academicSubjects)}
      </div>

    </section>
  `;
}

function subjectTable(rows) {
  return `
    <div class="table-wrap">
      <table class="data-table">

        <thead>
          <tr>
            <th>Subject Code</th>
            <th>Subject Name</th>
            <th>Description</th>
            <th>Units</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>
          ${rows.length
            ? rows.map(subject => `
                <tr>
                  <td>
                    <b>${esc(subject.subject_code)}</b>
                  </td>

                  <td>${esc(subject.subject_name)}</td>

                  <td>${esc(subject.description || '—')}</td>

                  <td>${esc(subject.units)}</td>

                  <td>
  <div class="sa-actions">
    <button
      type="button"
      class="btn btn-small btn-quiet"
      data-action="edit-subject"
      data-id="${esc(subject.id)}">
      Edit
    </button>

    <button
      type="button"
      class="btn btn-small btn-quiet"
      data-action="delete-subject"
      data-id="${esc(subject.id)}">
      Delete
    </button>
  </div>
</td>
                </tr>
              `).join('')
            : `<tr>
                 <td colspan="5">No subjects found.</td>
               </tr>`
          }
        </tbody>

      </table>
    </div>
  `;
}

function refreshManagedAppointmentTable() {

  const filteredRecords = getFilteredAppointments();

  const tableContainer = document.getElementById(
    'managedAppointmentTable'
  );

  const resultCount = document.getElementById(
    'appointmentResultCount'
  );

  if (tableContainer) {
    tableContainer.innerHTML =
      managedAppointmentTable(filteredRecords);
  }

  if (resultCount) {
    resultCount.textContent =
      `${filteredRecords.length} of ` +
      `${managedAppointments.length} appointments`;
  }
}

function getFilteredAppointments() {

  const search = appointmentFilters.search
    .trim()
    .toLowerCase();

  return managedAppointments.filter(item => {

    const searchableText = [
      item.student_name,
      item.student_number,
      item.faculty_name,
      item.subject_code,
      item.subject_name,
      item.section
    ].filter(Boolean).join(' ').toLowerCase();

    const appointmentDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date(item.appointment_date));

    return (
      (!search || searchableText.includes(search)) &&

      (!appointmentFilters.status ||
        item.status === appointmentFilters.status) &&

      (!appointmentFilters.faculty ||
        item.teacher_id === appointmentFilters.faculty) &&

      (!appointmentFilters.mode ||
        item.mode === appointmentFilters.mode) &&

      (!appointmentFilters.date ||
        appointmentDate === appointmentFilters.date)
    );

  });
}

function managedAppointmentTable(rows) {

  const statusClasses = {
    pending: 'warning',
    approved: 'info',
    completed: 'success',
    declined: 'danger',
    cancelled: 'neutral'
  };

  return `
    <div class="table-wrap">

      <table class="data-table">

        <thead>
          <tr>
            <th>Student</th>
            <th>Faculty</th>
            <th>Subject</th>
            <th>Appointment Schedule</th>
            <th>Mode</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>

        <tbody>

          ${rows.map(item => `

            <tr>

              <td>
                <strong>
                  ${esc(item.student_name || '—')}
                </strong>
                <br>
                <small>
                  ${esc(item.student_number || '')}
                </small>
              </td>

              <td>
                ${esc(item.faculty_name || '—')}
              </td>

              <td>
                <strong>
                  ${esc(item.subject_code || '—')}
                </strong>
                <br>
                <small>
                  ${esc(item.section || '')}
                </small>
              </td>

              <td>
                ${esc(
                  formatAppointmentDateTime(
                    item.appointment_date
                  )
                )}
              </td>

              <td>${esc(item.mode || '—')}</td>

              <td>
                <span class="pill ${
                  statusClasses[item.status] || 'neutral'
                }" style="text-transform:capitalize;">
                  ${esc(item.status)}
                </span>
              </td>

              <td>
                <button
                  class="btn btn-small btn-quiet"
                  data-action="view-appointment"
                  data-id="${esc(item.id)}"
                >
                  View Details
                </button>
              </td>

            </tr>

          `).join('') || `
            <tr>
              <td colspan="7">
                No appointment records found.
              </td>
            </tr>
          `}

        </tbody>

      </table>

    </div>
  `;
}

function viewAppointmentDetails(item) {

  const detail = (label, value) => `
    <div>
      <small style="color:#64748b;">
        ${esc(label)}
      </small>

      <p style="
        margin-top:4px;
        font-weight:500;
        overflow-wrap:anywhere;
      ">
        ${esc(value || '—')}
      </p>
    </div>
  `;

  openModal('Appointment Details', `

    <div class="sa-form-grid">

      ${detail('Student Name', item.student_name)}

      ${detail('Student Number', item.student_number)}

      ${detail('Program', item.program)}

      ${detail('Year Level', item.year_level)}

      ${detail('Faculty', item.faculty_name)}

      ${detail('Department', item.department)}

      ${detail('Subject Code', item.subject_code)}

      ${detail('Subject Name', item.subject_name)}

      ${detail('Section', item.section)}

      ${detail(
        'Academic Period',
        [item.academic_year, item.semester]
          .filter(Boolean)
          .join(' · ')
      )}

      ${detail(
        'Appointment Schedule',
        formatAppointmentDateTime(item.appointment_date)
      )}

      ${detail('Consultation Mode', item.mode)}

      ${detail(
        'Status',
        item.status
          ? item.status.charAt(0).toUpperCase() +
            item.status.slice(1)
          : '—'
      )}

      ${detail('Requested By', item.requester_name)}

      ${detail(
        'Date Requested',
        formatAppointmentDateTime(item.created_at)
      )}

      ${detail(
        'Last Updated',
        formatAppointmentDateTime(item.updated_at)
      )}

    </div>

    <div style="
      margin-top:20px;
      padding:14px;
      border:1px solid #e2e8f0;
      border-radius:8px;
    ">

      <strong>Reason for Appointment</strong>

      <p style="
        margin-top:8px;
        white-space:pre-wrap;
        overflow-wrap:anywhere;
      ">
        ${esc(item.reason || 'No reason provided.')}
      </p>

    </div>

    ${item.proposed_date ? `

      <div style="
        margin-top:16px;
        padding:14px;
        border:1px solid #e2e8f0;
        border-radius:8px;
      ">

        <h3 style="margin-bottom:12px;">
          Proposed Rescheduling
        </h3>

        <div class="sa-form-grid">

          ${detail(
            'Proposed Schedule',
            formatAppointmentDateTime(item.proposed_date)
          )}

          ${detail(
            'Proposed By',
            item.proposer_name
          )}

        </div>

        <div style="margin-top:12px;">

          ${detail(
            'Reason for Rescheduling',
            item.proposal_reason
          )}

        </div>

      </div>

    ` : ''}

    <p class="fine-print" style="margin-top:16px;">
      All schedules are displayed in Philippine Standard Time.
      This appointment record is read-only.
    </p>

  `);
}

function appointmentsPage() {

  const statuses = [
    'pending',
    'approved',
    'completed',
    'declined',
    'cancelled'
  ];

  const countStatus = status =>
    managedAppointments.filter(
      item => item.status === status
    ).length;

  const facultyOptions = [...new Map(
    managedAppointments
      .filter(item => item.teacher_id)
      .map(item => [
        item.teacher_id,
        item.faculty_name || 'Unknown Faculty'
      ])
  ).entries()].sort(
    (a, b) => a[1].localeCompare(b[1])
  );

  const filteredRecords = getFilteredAppointments();

  return `

    ${head(
      'Appointment Management',
      'Monitor consultation appointments across SINTALA.',
      `<button
        class="btn btn-small btn-quiet"
        data-action="reload-appointments"
      >
        Refresh Records
      </button>`
    )}

    ${appointmentsLoading ? `
      <section class="panel">
        <p>Loading appointment records...</p>
      </section>
    ` : appointmentsError ? `
      <section class="panel">
        <p style="color:#b91c1c;">
          ${esc(appointmentsError)}
        </p>

        <button
          class="btn btn-small btn-primary"
          data-action="reload-appointments"
        >
          Retry
        </button>
      </section>
    ` : `

      <div class="stats-grid">

        ${stat(
          'Total Appointments',
          managedAppointments.length,
          'All appointment records',
          '▣'
        )}

        ${stat(
          'Pending',
          countStatus('pending'),
          'Awaiting response',
          '◷'
        )}

        ${stat(
          'Approved',
          countStatus('approved'),
          'Confirmed appointments',
          '✓'
        )}

        ${stat(
          'Completed',
          countStatus('completed'),
          'Completed consultations',
          '✓'
        )}

      </div>

      <section class="panel">

        <div class="panel-heading">
          <div>
            <h2>Appointment Records</h2>
            <small>
              View student and faculty consultation appointments.
            </small>
          </div>
        </div>

        <div class="appointment-filters">

          <label>
            Search

            <input
              type="search"
              id="appointmentSearch"
              placeholder="Search student, faculty..."
              value="${esc(appointmentFilters.search)}"
            >
          </label>

          <label>
            Status

            <select id="appointmentStatusFilter">

              <option value="">All Statuses</option>

              ${statuses.map(status => `
                <option
                  value="${status}"
                  ${appointmentFilters.status === status
                    ? 'selected' : ''}
                >
                  ${status.charAt(0).toUpperCase() +
                    status.slice(1)}
                </option>
              `).join('')}

            </select>
          </label>

          <label>
            Faculty

            <select id="appointmentFacultyFilter">

              <option value="">All Faculty</option>

              ${facultyOptions.map(([id, name]) => `
                <option
                  value="${esc(id)}"
                  ${appointmentFilters.faculty === id
                    ? 'selected' : ''}
                >
                  ${esc(name)}
                </option>
              `).join('')}

            </select>
          </label>

          <label>
            Mode

            <select id="appointmentModeFilter">

              <option value="">All Modes</option>

              ${['On campus', 'Online'].map(mode => `
                <option
                  value="${esc(mode)}"
                  ${appointmentFilters.mode === mode
                    ? 'selected' : ''}
                >
                  ${esc(mode)}
                </option>
              `).join('')}

            </select>
          </label>

          <label>
            Appointment Date

            <input
              type="date"
              id="appointmentDateFilter"
              value="${esc(appointmentFilters.date)}"
            >
          </label>

        </div>

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          margin-bottom:16px;
          gap:12px;
        ">

          <span id="appointmentResultCount">
            ${filteredRecords.length}
            of
            ${managedAppointments.length}
            appointments
          </span>

          <button
            class="btn btn-small btn-quiet"
            data-action="clear-appointment-filters"
          >
            Clear Filters
          </button>

        </div>

        <div id="managedAppointmentTable">

          ${managedAppointmentTable(filteredRecords)}

        </div>

        <p class="fine-print" style="margin-top:16px;">
          Appointment records are read-only.
          All schedules are displayed in Philippine Standard Time.
        </p>

      </section>

    `}

  `;
}

function openModal(title,html){$('#modalTitle').textContent=title;modalBody.innerHTML=html;modal.hidden=false;const first=$('input,select',modalBody);if(first)first.focus()}
  function closeModal(){modal.hidden=true;modalBody.innerHTML=''}

  function accountForm(role) {

  if (!['Student', 'Faculty'].includes(role)) {
    toast('Admin accounts must be created by promoting Faculty.');
    return;
  }

  const student = role === 'Student';

  openModal(`Create ${role} account`, `
    <form id="accountForm" data-role="${role}">

      <div class="sa-form-grid">

        <label>
          First name
          <input
            name="first_name"
            required
            maxlength="100"
            placeholder="Enter first name">
        </label>

        <label>
          Middle name (optional)
          <input
            name="middle_name"
            maxlength="100"
            placeholder="Enter middle name">
        </label>

        <label class="full">
          Last name
          <input
            name="last_name"
            required
            maxlength="100"
            placeholder="Enter last name">
        </label>

        <label class="full">
  Email address
  <input
    name="email"
    type="email"
    required
    placeholder="Enter email address">
</label>

        <label>
  Password
  <div style="position: relative;">
    <input
      id="accountPassword"
      name="password"
      type="password"
      minlength="8"
      autocomplete="new-password"
      required
      placeholder="At least 8 characters"
      style="width: 100%; padding-right: 60px;">

    <button
      type="button"
      id="toggleAccountPassword"
      aria-pressed="false"
      style="
        position: absolute;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        background: transparent;
        border: none;
        color: var(--muted);
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
      ">
      Show
    </button>
  </div>
</label>

        <label>
          Role
          <input value="${role}" readonly>
        </label>

        ${!student ? `
          <label class="full">
            Department
            <input
              name="department"
              required
              maxlength="150"
              placeholder="Enter department">
          </label>
        ` : `
          <div class="sa-note full">
            Student number and birthday must be assigned
            before the student can sign in.
          </div>
        `}

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          class="btn btn-small btn-primary"
          type="submit">
          Create account
        </button>

      </div>

        </form>
  `);

  const passwordInput = document.getElementById(
    'accountPassword'
  );

  const togglePassword = document.getElementById(
    'toggleAccountPassword'
  );

  togglePassword.addEventListener('click', () => {

    const isHidden = passwordInput.type === 'password';

    passwordInput.type = isHidden ? 'text' : 'password';

    togglePassword.textContent = isHidden ? 'Hide' : 'Show';

    togglePassword.setAttribute(
      'aria-pressed',
      String(isHidden)
    );

  });
}

  function assignStudent(id = '') {

  const s = students.find(x => x.studentId === id) || {};

  openModal('Assign student number and birthday', `
    <form id="studentForm">

      <div class="sa-form-grid">

        <label class="full">
          Student account

          <select name="student_id" required
            ${id ? 'disabled' : ''}>

            <option value="">Select student</option>

            ${students.map(student => `
              <option
                value="${esc(student.studentId)}"
                ${student.studentId === id ? 'selected' : ''}>
                ${esc(student.name)}
                — ${esc(student.id || 'Not assigned')}
              </option>
            `).join('')}

          </select>
        </label>

        ${id ? `
          <input type="hidden"
            name="student_id"
            value="${esc(id)}">
        ` : ''}

        <label>
  Student number
  <input
    name="student_number"
    value="${esc(s.id || '')}"
    required
    placeholder="2026-12345-MN-0">
</label>

        <label>
          Birthday
          <input
            type="date"
            name="birthday"
            value="${esc(s.birthday || '')}"
            required>
        </label>

        <label class="full">
          Program
          <input
            name="program"
            value="${esc(s.program || '')}"
            placeholder="BS Computer Engineering">
        </label>

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          class="btn btn-small btn-primary"
          type="submit">
          Save student details
        </button>

      </div>

    </form>
  `);

  const form = document.getElementById('studentForm');
  const select = form.querySelector('select');

  form.addEventListener('submit', async e => {
  e.preventDefault();
  e.stopPropagation();

  const f = new FormData(form);
  const submitButton = form.querySelector('[type="submit"]');

  if (submitButton.disabled) return;

  submitButton.disabled = true;
  submitButton.textContent = 'Saving...';

  try {

    await superAdminRequest('assign-student-info', {
  student_id: f.get('student_id'),
  student_number: f.get('student_number').trim(),
  birthday: f.get('birthday'),
  program: f.get('program').trim()
});

    closeModal();

    activeView = 'accounts';

    await loadSuperAdminAccounts();

    toast('Student information saved successfully.');

  } catch (error) {

    console.error('Student information error:', error);

    toast(
      error.message || 'Unable to save student information.'
    );

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = 'Save student details';

  }
});

  select.addEventListener('change', () => {

    const selected = students.find(
      student => student.studentId === select.value
    );

    form.elements.namedItem('student_number').value =
  selected?.id || '';

    form.elements.namedItem('birthday').value =
      selected?.birthday || '';

    form.elements.namedItem('program').value =
      selected?.program || '';
  });
}

async function updateAccountStatus(user, newStatus) {

  if (!['Student', 'Faculty', 'Admin'].includes(user.role)) {
    toast('The status of this account cannot be modified.');
    return;
  }

  if (!['active', 'inactive'].includes(newStatus)) {
    toast('Invalid account status.');
    return;
  }

  const isActivating = newStatus === 'active';

  const message = isActivating
    ? `Are you sure you want to activate the account of ${user.name}? This will restore their ability to log in.`
    : `Are you sure you want to deactivate the account of ${user.name}? They will no longer be able to log in. Their existing records will be preserved.`;

  if (!confirm(message)) {
    return;
  }

  try {

    await superAdminRequest('update-user-status', {
      user_id: user.id,
      status: newStatus
    });

    activeView = 'accounts';

    await loadSuperAdminAccounts();

    toast(
      isActivating
        ? 'Account activated successfully.'
        : 'Account deactivated successfully.'
    );

  } catch (error) {

    console.error('Account status update error:', error);

    toast(
      error.message || 'Unable to update account status.'
    );

  }
}

function resetPasswordForm(user) {
  if (!['Student', 'Faculty', 'Admin'].includes(user.role)) {
    toast('The password of this account cannot be reset.');
    return;
  }

  openModal('Reset password', `
    <form id="resetPasswordForm" data-id="${esc(user.id)}">

      <div class="sa-note">
        Resetting password for
        <strong>${esc(user.name)}</strong>
        (${esc(user.role)})
      </div>

      <div class="sa-form-grid">

        <label class="full">
          New password

          <div style="position: relative;">

            <input
              id="resetNewPassword"
              name="new_password"
              type="password"
              minlength="8"
              autocomplete="new-password"
              placeholder="At least 8 characters"
              required
              style="width: 100%; padding-right: 60px;">

            <button
              type="button"
              data-toggle-password="resetNewPassword"
              aria-pressed="false"
              style="
                position: absolute;
                right: 10px;
                top: 50%;
                transform: translateY(-50%);
                background: transparent;
                border: none;
                color: var(--muted);
                cursor: pointer;
                font-size: 12px;
                font-weight: 600;
              ">
              Show
            </button>

          </div>
        </label>

        <label class="full">
          Confirm password

          <div style="position: relative;">

            <input
              id="resetConfirmPassword"
              name="confirm_password"
              type="password"
              minlength="8"
              autocomplete="new-password"
              placeholder="Re-enter new password"
              required
              style="width: 100%; padding-right: 60px;">

            <button
              type="button"
              data-toggle-password="resetConfirmPassword"
              aria-pressed="false"
              style="
                position: absolute;
                right: 10px;
                top: 50%;
                transform: translateY(-50%);
                background: transparent;
                border: none;
                color: var(--muted);
                cursor: pointer;
                font-size: 12px;
                font-weight: 600;
              ">
              Show
            </button>

          </div>
        </label>

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-small btn-primary">
          Reset password
        </button>

      </div>

    </form>
  `);

  // Show or hide each password independently.
  const form = document.getElementById('resetPasswordForm');

  form.querySelectorAll('[data-toggle-password]')
    .forEach(button => {

      button.addEventListener('click', () => {

        const input = document.getElementById(
          button.dataset.togglePassword
        );

        const isHidden = input.type === 'password';

        input.type = isHidden ? 'text' : 'password';

        button.textContent = isHidden ? 'Hide' : 'Show';

        button.setAttribute(
          'aria-pressed',
          String(isHidden)
        );

      });

    });
}

function editAccountForm(user) {

  if (!['Student', 'Faculty', 'Admin'].includes(user.role)) {
    toast('This account cannot be edited.');
    return;
  }

  const isStudent = user.role === 'Student';

  openModal('Edit account', `
    <form id="editUserForm" data-id="${esc(user.id)}">

      <div class="sa-form-grid">

        <label>
          First name
          <input
            name="first_name"
            required
            maxlength="100"
            value="${esc(user.firstName || '')}">
        </label>

        <label>
          Middle name (optional)
          <input
            name="middle_name"
            maxlength="100"
            value="${esc(user.middleName || '')}">
        </label>

        <label>
          Last name
          <input
            name="last_name"
            required
            maxlength="100"
            value="${esc(user.lastName || '')}">
        </label>

        <label>
          Role
          <input
            value="${esc(user.role)}"
            readonly>
        </label>

        <label class="full">
          Email address
          <input
            name="email"
            type="email"
            required
            maxlength="255"
            value="${esc(user.email || '')}">
        </label>

        ${!isStudent ? `
          <label class="full">
            Department
            <input
              name="department"
              required
              maxlength="150"
              value="${esc(user.department || '')}">
          </label>
        ` : ''}

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          class="btn btn-small btn-primary"
          type="submit">
          Save changes
        </button>

      </div>

    </form>
  `);
}

function managedClassForm(record = null) {

  const editing = record !== null;

  const subjectOptions = academicSubjects.map(subject => `
    <option
      value="${esc(subject.id)}"
      ${record?.subject_id === subject.id ? 'selected' : ''}>
      ${esc(subject.subject_code)} - ${esc(subject.subject_name)}
    </option>
  `).join('');

  const facultyOptions = users
    .filter(user =>
      ['Faculty', 'Admin'].includes(user.role) &&
      user.status === 'Active'
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(user => `
      <option
        value="${esc(user.id)}"
        ${record?.teacher_id === user.id ? 'selected' : ''}>
        ${esc(user.name)}
      </option>
    `).join('');

  const unavailableFaculty = record?.teacher_id &&
    !users.some(user =>
      user.id === record.teacher_id &&
      ['Faculty', 'Admin'].includes(user.role) &&
      user.status === 'Active'
    );

  const semesters = [
    '1st Semester',
    '2nd Semester',
    'Summer'
  ];

  const semesterOptions = semesters.map(semester => `
    <option
      value="${semester}"
      ${(record?.semester || '1st Semester') === semester
        ? 'selected'
        : ''}>
      ${semester}
    </option>
  `).join('');

  openModal(
    editing ? 'Edit Class' : 'Create Class',
    `
    <form id="managedClassForm"
          data-id="${esc(record?.id || '')}">

      <div class="sa-form-grid">

        <label class="full">
          Subject

          <select name="subject_id" required>
            <option value="">Select subject</option>
            ${subjectOptions}
          </select>

        </label>

        <label class="full">
          Assigned Faculty

          <select name="teacher_id">
            <option value="">Unassigned</option>

            ${unavailableFaculty ? `
              <option value="${esc(record.teacher_id)}" selected disabled>
                Current faculty unavailable — select a replacement
              </option>
            ` : ''}

            ${facultyOptions}
          </select>

        </label>

        <label>
          Section

          <input
            name="section"
            maxlength="100"
            placeholder="e.g. BSCpE 3-1"
            value="${esc(record?.section || '')}"
            required
          >

        </label>

        <label>
          Academic Year

          <input
            name="academic_year"
            placeholder="YYYY-YYYY"
            maxlength="9"
            value="${esc(record?.academic_year || '2026-2027')}"
            required
          >

        </label>

        <label>
          Semester

          <select name="semester" required>
            ${semesterOptions}
          </select>

        </label>

        <label>
          Room

          <input
            name="room"
            maxlength="100"
            placeholder="Enter room"
            value="${esc(record?.room || '')}"
          >

        </label>

        <label class="full">
          Schedule

          <input
            name="schedule"
            placeholder="Enter class schedule"
            value="${esc(record?.schedule || '')}"
          >

        </label>

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-small btn-primary">
          ${editing ? 'Save Changes' : 'Create Class'}
        </button>

      </div>

    </form>
    `
  );
}

function prerequisiteForm() {
  if (academicSubjects.length < 2) {
    toast('At least two subjects are required.');
    return;
  }

  const options = academicSubjects.map(subject => `
    <option value="${esc(subject.id)}">
      ${esc(subject.subject_code)} - ${esc(subject.subject_name)}
    </option>
  `).join('');

  openModal('Add Prerequisite', `

    <form id="prerequisiteForm">

      <div class="sa-form-grid">

        <label class="full">
          Subject

          <select name="subject_id" required>
            <option value="">Select subject</option>
            ${options}
          </select>

        </label>

        <label class="full">
          Prerequisite Subject

          <select name="prerequisite_subject_id" required>
            <option value="">Select prerequisite</option>
            ${options}
          </select>

        </label>

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-small btn-primary">
          Add Prerequisite
        </button>

      </div>

    </form>
  `);
}

async function deletePrerequisite(id) {

  const prerequisite = academicPrerequisites.find(
    item => item.id === id
  );

  if (!prerequisite) return;

  if (!confirm('Remove this prerequisite relationship?')) {
    return;
  }

  try {

    await curriculumRequest('delete-prerequisite', {
      id: id
    });

    await loadAcademicData();

    toast('Prerequisite removed successfully.');

  } catch (error) {

    toast(
      error.message || 'Unable to remove prerequisite.'
    );

  }
}

function subjectForm(subject = null) {

  const editing = subject !== null;

  openModal(
    editing ? 'Edit Subject' : 'Add Subject',
    `
    <form id="subjectForm"
          data-id="${esc(subject?.id || '')}">

      <div class="sa-form-grid">

        <label>
          Subject Code
          <input
            name="subject_code"
            maxlength="50"
            value="${esc(subject?.subject_code || '')}"
            placeholder="Enter subject code"
            required
          >
        </label>

        <label>
          Units
          <input
            name="units"
            type="number"
            min="0.01"
            step="any"
            value="${esc(subject?.units ?? 3)}"
            required
          >
        </label>

        <label class="full">
          Subject Name
          <input
            name="subject_name"
            maxlength="255"
            value="${esc(subject?.subject_name || '')}"
            placeholder="Enter subject name"
            required
          >
        </label>

        <label class="full">
          Description (Optional)
          <textarea
            name="description"
            rows="4"
            placeholder="Enter subject description"
          >${esc(subject?.description || '')}</textarea>
        </label>

      </div>

      <div class="sa-modal-actions">

        <button
          type="button"
          class="btn btn-small btn-ghost"
          data-action="close-modal">
          Cancel
        </button>

        <button
          type="submit"
          class="btn btn-small btn-primary">
          ${editing ? 'Save Changes' : 'Add Subject'}
        </button>

      </div>

    </form>
    `
  );
}

async function deleteSubject(subject) {

  if (!subject) return;

  const confirmed = confirm(
    `Permanently delete ${subject.subject_code} - ${subject.subject_name}?`
  );

  if (!confirmed) return;

  try {

    await curriculumRequest('delete-subject', {
      id: subject.id
    });

    await loadAcademicData();

    toast('Subject deleted successfully.');

  } catch (error) {

    toast(
      error.message || 'Unable to delete subject.'
    );

  }
}

  async function handleAction(action,id){if (action === 'reload-appointments') {

  await loadManagedAppointments();

  return;
}

if (action === 'clear-appointment-filters') {

  appointmentFilters = {
    search: '',
    status: '',
    date: '',
    faculty: '',
    mode: ''
  };

  render();

  return;
}

if (action === 'view-appointment') {

  const appointment = managedAppointments.find(
    item => item.id === id
  );

  if (!appointment) {
    toast('Appointment record not found.');
    return;
  }

  viewAppointmentDetails(appointment);

  return;
}const user=users.find(u=>u.id===id);if (action === 'enroll-students') {

  enrollStudentsForm();

  return;
}

if (action === 'manage-enrollment-status') {

  enrollmentStatusForm(id);

  return;
}

if (action === 'clear-class-filters') {

  classFilters = {
    search: '',
    academicYear: '',
    semester: '',
    faculty: ''
  };

  render();

  return;
}if (action === 'create-class') {

  managedClassForm();

  return;
}

if (action === 'edit-class') {

  const record = academicClasses.find(
    item => item.id === id
  );

  if (record) {
    managedClassForm(record);
  }

  return;
}if (action === 'add-prerequisite') {
  prerequisiteForm();
  return;
}

if (action === 'delete-prerequisite') {
  await deletePrerequisite(id);
  return;
}
if (action === 'create-subject') {
  subjectForm();
  return;
}

if (action === 'edit-subject') {

  const subject = academicSubjects.find(
    item => item.id === id
  );

  if (subject) {
    subjectForm(subject);
  }

  return;
}

if (action === 'delete-subject') {

  const subject = academicSubjects.find(
    item => item.id === id
  );

  if (subject) {
    await deleteSubject(subject);
  }

  return;
}
if(action==='create-student')accountForm('Student');if(action==='create-faculty')accountForm('Faculty');if(action==='assign-student')assignStudent();if(action==='edit-student')assignStudent(id);if(action==='close-modal')closeModal();if (action === 'promote' && user) {

  if (!confirm(`Promote ${user.name} to Admin?`)) {
    return;
  }

  try {
    await superAdminRequest('promote-faculty', {
      user_id: user.id
    });

    await loadSuperAdminAccounts();

    toast(`${user.name} successfully promoted to Admin.`);

  } catch (error) {
    console.error('Faculty promotion error:', error);
    toast(error.message || 'Unable to promote Faculty.');
  }

  return;
}
if (action === 'demote' && user) {

  if (!confirm(`Demote ${user.name} to Faculty?`)) {
    return;
  }

  try {
    await superAdminRequest('demote-admin', {
      user_id: user.id
    });

    await loadSuperAdminAccounts();

    toast(`${user.name} successfully demoted to Faculty.`);

  } catch (error) {
    console.error('Admin demotion error:', error);
    toast(error.message || 'Unable to demote Admin.');
  }

  return;
}
  if (action === 'activate-user' && user) {
  await updateAccountStatus(user, 'active');
  return;
}

if (action === 'deactivate-user' && user) {
  await updateAccountStatus(user, 'inactive');
  return;
}
if(action==='grade-info'){openModal('Grade management',`<p>Super Admin has permission to manage grade records across the system.</p><div class="sa-note">Connect this action to the gradebook backend to review, update, and audit grade records. The current prototype does not modify live grades.</div><div class="sa-modal-actions"><button class="btn btn-small btn-primary" data-action="close-modal">Close</button></div>`)} }

document.addEventListener('input', e => {

  if (e.target.id !== 'subjectSearch') return;

  const query = e.target.value.trim().toLowerCase();

  const filteredSubjects = academicSubjects.filter(subject =>
    [
      subject.subject_code,
      subject.subject_name,
      subject.description
    ].some(value =>
      String(value || '').toLowerCase().includes(query)
    )
  );

  const table = document.getElementById('subjectTable');

  if (table) {
    table.innerHTML = subjectTable(filteredSubjects);
  }

});

// Class Management search
document.addEventListener('input', e => {

  if (e.target.id !== 'classSearch') return;

  classFilters.search = e.target.value;

  refreshManagedClassTable();

});


// Enrollment Management search
document.addEventListener('input', e => {

  if (e.target.id !== 'enrollmentSearch') return;

  enrollmentFilters.search = e.target.value;

  const table = document.getElementById(
    'managedEnrollmentTable'
  );

  if (table) {

    table.innerHTML = managedEnrollmentTable(
      getFilteredEnrollments()
    );

  }

});

document.addEventListener('input', e => {

  if (e.target.id !== 'gradeRecordSearch') return;

  gradeRecordFilters.search = e.target.value;

  const filteredRecords = getFilteredGradeRecords();

  const tableContainer = document.getElementById(
    'managedGradeRecordsTable'
  );

  const resultCount = document.getElementById(
    'gradeRecordResultCount'
  );

  if (tableContainer) {

    tableContainer.innerHTML =
      managedGradeRecordsTable(filteredRecords);

  }

  if (resultCount) {

    resultCount.textContent =
      `${filteredRecords.length} of ` +
      `${academicGradeRecords.students.length} students`;

  }

});

document.addEventListener('input', e => {

  if (e.target.id !== 'appointmentSearch') return;

  appointmentFilters.search = e.target.value;

  refreshManagedAppointmentTable();

});

// Enroll Students modal search
document.addEventListener('input', e => {

  if (e.target.id !== 'enrollStudentSearch') return;

  const query = e.target.value.trim().toLowerCase();

  document.querySelectorAll(
    '.enrollment-student-option'
  ).forEach(option => {

    option.style.display =
      option.dataset.search.includes(query)
        ? 'flex'
        : 'none';

  });

  updateEnrollmentSelectionCount();

});

document.addEventListener('change', e => {

  if (e.target.id === 'classYearFilter') {

    classFilters.academicYear = e.target.value;

  } else if (e.target.id === 'classSemesterFilter') {

    classFilters.semester = e.target.value;

  } else if (e.target.id === 'classFacultyFilter') {

    classFilters.faculty = e.target.value;

  } else {

    return;

  }

  refreshManagedClassTable();

});

document.addEventListener('change', e => {

  if (e.target.id === 'enrollmentYearFilter') {

    enrollmentFilters.academicYear = e.target.value;
    enrollmentFilters.search = '';

    loadManagedEnrollments('');

    return;
  }

  if (e.target.id === 'enrollmentSemesterFilter') {

    enrollmentFilters.semester = e.target.value;
    enrollmentFilters.search = '';

    loadManagedEnrollments('');

    return;
  }

  if (e.target.id === 'enrollmentClassFilter') {

    enrollmentFilters.search = '';

    loadManagedEnrollments(e.target.value);

    return;
  }

});

document.addEventListener('change', async e => {

  if (e.target.id === 'gradeRecordYearFilter') {

    gradeRecordFilters.academicYear = e.target.value;

    await loadManagedGradeRecords('');

    return;
  }

  if (e.target.id === 'gradeRecordSemesterFilter') {

    gradeRecordFilters.semester = e.target.value;

    await loadManagedGradeRecords('');

    return;
  }

  if (e.target.id === 'gradeRecordClassFilter') {

    await loadManagedGradeRecords(e.target.value);

    return;
  }

});

document.addEventListener('change', e => {

  const filterFields = {
    appointmentStatusFilter: 'status',
    appointmentFacultyFilter: 'faculty',
    appointmentModeFilter: 'mode',
    appointmentDateFilter: 'date'
  };

  const field = filterFields[e.target.id];

  if (!field) return;

  appointmentFilters[field] = e.target.value;

  refreshManagedAppointmentTable();

});

document.addEventListener('change', e => {

  if (e.target.id === 'selectAllEnrollmentStudents') {

    document.querySelectorAll(
      '.enrollment-student-option'
    ).forEach(option => {

      if (option.style.display !== 'none') {

        option.querySelector('input').checked =
          e.target.checked;

      }

    });

    updateEnrollmentSelectionCount();

    return;
  }

  if (e.target.name === 'student_ids') {

    updateEnrollmentSelectionCount();

  }

});

document.addEventListener('click', async e => {
  const academicTabButton =
    e.target.closest('[data-academic-tab]');

  if (academicTabButton) {
    academicTab = academicTabButton.dataset.academicTab;
    render();
    return;
  }

  const nav = e.target.closest('[data-view]');

  if (nav) {
    activeView = nav.dataset.view;

    if (activeView === 'academic' && !academicLoaded) {
      loadAcademicData();
    } 
    if (activeView === 'appointments' && !appointmentsLoaded) {
  await loadManagedAppointments();
}
    else {
      render();
    }

    return;
  }

  const a = e.target.closest('[data-action]');

  if (a) {

    if (a.dataset.action === 'reload-academic') {
      loadAcademicData();
      return;
    }

    handleAction(a.dataset.action, a.dataset.id);
    return;
  }

});

document.addEventListener('submit', async e => {

if (e.target.id === 'enrollmentStatusForm') {

  e.preventDefault();

  const form = e.target;

  const enrollmentId = form.dataset.id;

  const currentStatus = form.dataset.currentStatus;

  const classId = selectedEnrollmentClass;

  const formData = new FormData(form);

  const status = formData.get('status');

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  if (status === currentStatus) {

    toast('Please select a different status.');

    return;
  }

  if (!confirm(
    `Are you sure you want to change this enrollment status to ${status}?`
  )) {
    return;
  }

  submitButton.disabled = true;

  submitButton.textContent = 'Saving...';

  try {

    await curriculumRequest(
      'update-enrollment-status',
      {
        enrollment_id: enrollmentId,
        status: status
      }
    );

    closeModal();

    await loadManagedEnrollments(classId);

    toast('Enrollment status updated successfully.');

  } catch (error) {

    toast(
      error.message ||
      'Unable to update enrollment status.'
    );

  } finally {

    submitButton.disabled = false;

    submitButton.textContent = 'Save Changes';

  }

  return;
}

if (e.target.id === 'enrollStudentsForm') {

  e.preventDefault();

  const form = e.target;

  const classId = form.dataset.classId;

  const formData = new FormData(form);

  const studentIds = formData.getAll('student_ids');

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  // Validate selected class.
  if (!classId) {
    toast('Please select a class.');
    return;
  }

  // Validate selected students.
  if (studentIds.length === 0) {
    toast('Please select at least one student.');
    return;
  }

  if (studentIds.length > 100) {
    toast('You can only enroll 100 students at once.');
    return;
  }

  // Confirm enrollment.
  if (!confirm(
    `Are you sure you want to enroll ${studentIds.length} student(s) in this class?`
  )) {
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Enrolling...';

  try {

    await curriculumRequest(
      'enroll-managed-students',
      {
        class_id: classId,
        student_ids: studentIds
      }
    );

    closeModal();

    await loadManagedEnrollments(classId);

    toast(
      `${studentIds.length} student(s) enrolled successfully.`
    );

  } catch (error) {

    toast(
      error.message || 'Unable to enroll students.'
    );

  } finally {

    submitButton.disabled = false;

    submitButton.textContent =
      'Enroll Selected Students';

  }

  return;
}

if (e.target.id === 'managedClassForm') {

  e.preventDefault();

  const form = e.target;
  const f = new FormData(form);

  const classId = form.dataset.id;
  const editing = Boolean(classId);

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  const facultySelect = form.elements.namedItem('teacher_id');

  if (facultySelect.selectedOptions[0]?.disabled) {
    toast('Please select an active faculty member or Unassigned.');
    return;
  }

  const payload = {
    subject_id: f.get('subject_id'),
    teacher_id: f.get('teacher_id') || '',
    section: f.get('section').trim(),
    academic_year: f.get('academic_year').trim(),
    semester: f.get('semester'),
    schedule: f.get('schedule').trim(),
    room: f.get('room').trim()
  };

  // Validate required information.
  if (
    !payload.subject_id ||
    !payload.section ||
    !payload.academic_year ||
    !payload.semester
  ) {

    toast('Please complete all required fields.');

    return;
  }

  // Validate academic year.
  const years = payload.academic_year.match(
    /^(\d{4})-(\d{4})$/
  );

  if (
    !years ||
    Number(years[2]) !== Number(years[1]) + 1
  ) {

    toast('Enter a valid academic year, such as 2026-2027.');

    return;
  }

  // Check for duplicate classes.
  const duplicate = academicClasses.some(item =>
    item.id !== classId &&
    item.subject_id === payload.subject_id &&
    item.section.trim().toLowerCase() ===
      payload.section.toLowerCase() &&
    item.academic_year === payload.academic_year &&
    item.semester === payload.semester
  );

  if (duplicate) {

    toast('This class already exists.');

    return;
  }

  if (editing) {
    payload.id = classId;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Saving...';

  try {

    await curriculumRequest(
      editing
        ? 'update-managed-class'
        : 'create-managed-class',
      payload
    );

    closeModal();

    await loadAcademicData();

    toast(
      editing
        ? 'Class updated successfully.'
        : 'Class created successfully.'
    );

  } catch (error) {

    toast(
      error.message || 'Unable to save class.'
    );

  } finally {

    submitButton.disabled = false;

    submitButton.textContent = editing
      ? 'Save Changes'
      : 'Create Class';

  }

  return;
}

if (e.target.id === 'prerequisiteForm') {

  e.preventDefault();

  const form = e.target;
  const f = new FormData(form);

  const subjectId = f.get('subject_id');
  const prerequisiteId = f.get('prerequisite_subject_id');

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  if (!subjectId || !prerequisiteId) {
    toast('Please select both subjects.');
    return;
  }

  if (subjectId === prerequisiteId) {
    toast('A subject cannot be its own prerequisite.');
    return;
  }

  const duplicate = academicPrerequisites.some(item =>
    item.subject_id === subjectId &&
    item.prerequisite_subject_id === prerequisiteId
  );

  if (duplicate) {
    toast('This prerequisite already exists.');
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Saving...';

  try {

    await curriculumRequest('add-prerequisite', {
      subject_id: subjectId,
      prerequisite_subject_id: prerequisiteId
    });

    closeModal();

    await loadAcademicData();

    toast('Prerequisite added successfully.');

  } catch (error) {

    toast(
      error.message || 'Unable to add prerequisite.'
    );

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = 'Add Prerequisite';

  }

  return;
}

  if (e.target.id === 'subjectForm') {

  e.preventDefault();

  const form = e.target;
  const f = new FormData(form);

  const subjectId = form.dataset.id;
  const editing = Boolean(subjectId);

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  const subjectCode = f.get('subject_code').trim();
  const subjectName = f.get('subject_name').trim();
  const description = f.get('description').trim();
  const units = Number(f.get('units'));

  if (!subjectCode || !subjectName) {
    toast('Subject code and subject name are required.');
    return;
  }

  if (!Number.isFinite(units) || units <= 0) {
    toast('Units must be greater than zero.');
    return;
  }

  const duplicate = academicSubjects.some(subject =>
    subject.id !== subjectId &&
    subject.subject_code.toLowerCase() ===
      subjectCode.toLowerCase()
  );

  if (duplicate) {
    toast('This subject code already exists.');
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Saving...';

  try {

    const payload = {
      subject_code: subjectCode,
      subject_name: subjectName,
      description: description,
      units: units
    };

    if (editing) {
      payload.id = subjectId;
    }

    await curriculumRequest(
      editing ? 'update-subject' : 'create-subject',
      payload
    );

    closeModal();

    await loadAcademicData();

    toast(
      editing
        ? 'Subject updated successfully.'
        : 'Subject created successfully.'
    );

  } catch (error) {

    toast(
      error.message || 'Unable to save subject.'
    );

  } finally {

    submitButton.disabled = false;

    submitButton.textContent = editing
      ? 'Save Changes'
      : 'Add Subject';

  }

  return;
}

  if (e.target.id === 'accountForm') {

    e.preventDefault();

    const form = e.target;
    const f = new FormData(form);
    const role = form.dataset.role;

    const submitButton = form.querySelector(
      '[type="submit"]'
    );

    if (!['Student', 'Faculty'].includes(role)) {
      toast('Invalid account role.');
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Creating account...';

    try {

      const firstName = f.get('first_name').trim();
const middleName = f.get('middle_name').trim();
const lastName = f.get('last_name').trim();
const accountEmail = f.get('email').trim().toLowerCase();

const requiredDomain =
  role === 'Student' ? 'gmail.com' : 'pup.edu.ph';

const emailDomain = accountEmail.split('@').pop();

// Validate required name fields.
if (!firstName || !lastName) {
  throw new Error(
    'First name and last name are required.'
  );
}

// Validate email domain.
if (emailDomain !== requiredDomain) {
  throw new Error(
    `${role} accounts must use an @${requiredDomain} email address.`
  );
}

// Submit account information to the backend.
await superAdminRequest('create-user', {
  first_name: firstName,
  middle_name: middleName,
  last_name: lastName,
  email: accountEmail,
  password: f.get('password'),
  role: role === 'Faculty' ? 'teacher' : 'student',
  department: (f.get('department') || '').trim()
});

closeModal();
activeView = 'accounts';
await loadSuperAdminAccounts();

if (role === 'Student') {

  const createdStudent = users.find(user =>
    user.role === 'Student' &&
    user.email.toLowerCase() === accountEmail.toLowerCase()
  );

  if (!createdStudent || !createdStudent.studentId) {
    toast('Account created, but the student profile could not be retrieved.');
    return;
  }

  assignStudent(createdStudent.studentId);

  toast('Student account created. Please assign student details.');

} else {

  toast('Faculty account created successfully.');

}

    } catch (error) {

      console.error('Account creation error:', error);

      toast(
        error.message || 'Unable to create account.'
      );

    } finally {

      submitButton.disabled = false;
      submitButton.textContent = 'Create account';

    }

    return;
  }

if (e.target.id === 'resetPasswordForm') {

  e.preventDefault();

  const form = e.target;
  const f = new FormData(form);

  const user = users.find(
    account => account.id === form.dataset.id
  );

  if (!user) {
    toast('Account not found.');
    return;
  }

  if (!['Student', 'Faculty', 'Admin'].includes(user.role)) {
    toast('The password of this account cannot be reset.');
    return;
  }

  const newPassword = f.get('new_password');
  const confirmPassword = f.get('confirm_password');

  // Validate password length.
  if (
    Array.from(newPassword).length < 8 ||
    new TextEncoder().encode(newPassword).length > 72
  ) {
    toast(
      'Password must contain at least 8 characters and must not exceed 72 bytes.'
    );
    return;
  }

  // Check whether both passwords match.
  if (newPassword !== confirmPassword) {
    toast('The passwords do not match.');
    return;
  }

  // Confirm the password reset.
  if (!confirm(
    `Are you sure you want to reset the password of ${user.name}?`
  )) {
    return;
  }

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  submitButton.disabled = true;
  submitButton.textContent = 'Resetting password...';

  try {

    await superAdminRequest('reset-user-password', {
      user_id: user.id,
      new_password: newPassword,
      confirm_password: confirmPassword
    });

    closeModal();

    toast('Password reset successfully.');

  } catch (error) {

    toast(
      error.message || 'Unable to reset password.'
    );

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = 'Reset password';

  }

  return;
}

  if (e.target.id === 'editUserForm') {

  e.preventDefault();

  const form = e.target;
  const f = new FormData(form);

  const user = users.find(
    account => account.id === form.dataset.id
  );

  if (!user) {
    toast('Account not found.');
    return;
  }

  if (!['Student', 'Faculty', 'Admin'].includes(user.role)) {
    toast('This account cannot be edited.');
    return;
  }

  const submitButton = form.querySelector(
    '[type="submit"]'
  );

  submitButton.disabled = true;
  submitButton.textContent = 'Saving changes...';

  try {

    const firstName = f.get('first_name').trim();
    const middleName = f.get('middle_name').trim();
    const lastName = f.get('last_name').trim();
    const email = f.get('email').trim().toLowerCase();
    const department = (f.get('department') || '').trim();

    if (!firstName || !lastName) {
      throw new Error(
        'First name and last name are required.'
      );
    }

    const requiredDomain = user.role === 'Student'
      ? 'gmail.com'
      : 'pup.edu.ph';

    const emailDomain = email.split('@').pop();

    if (emailDomain !== requiredDomain) {
      throw new Error(
        `${user.role} accounts must use an @${requiredDomain} email address.`
      );
    }

    if (user.role !== 'Student' && !department) {
      throw new Error('Department is required.');
    }

    await superAdminRequest('update-user', {
      user_id: user.id,
      first_name: firstName,
      middle_name: middleName,
      last_name: lastName,
      email: email,
      department: department
    });

    closeModal();

    activeView = 'accounts';

    await loadSuperAdminAccounts();

    toast('Account updated successfully.');

  } catch (error) {

    console.error('Account update error:', error);

    toast(
      error.message || 'Unable to update account.'
    );

  } finally {

    submitButton.disabled = false;
    submitButton.textContent = 'Save changes';

  }

  return;
}

});

  document.addEventListener('input',e=>{if(e.target.id==='accountSearch')filterAccounts()});document.addEventListener('change',e=>{if(e.target.id==='roleFilter')filterAccounts()});
  function filterAccounts(){const q=($('#accountSearch')?.value||'').toLowerCase(),r=$('#roleFilter')?.value||'all';const rows=users.filter(u=>(r==='all'||u.role===r)&&[u.name,u.email,u.id].some(v=>v.toLowerCase().includes(q)));$('#accountTable').innerHTML=accountTable(rows)}
  $('#globalSearch').addEventListener('input',e=>{if(activeView!=='accounts'){activeView='accounts';render()}const search=$('#accountSearch');if(search){search.value=e.target.value;filterAccounts()}});
  $('#closeModal').addEventListener('click', closeModal);

  modal.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });

  $('#signOut').addEventListener('click', async () => {
    if (!confirm('Sign out of the Super Admin workspace?')) {
      return;
    }

    const button = $('#signOut');
    button.disabled = true;
    try {
      // Retrieve the CSRF token.
      const csrfResponse = await fetch(
        `${AUTH_URL}?action=csrf`,
        {
          credentials: 'same-origin',
          cache: 'no-store'
        } 
      );

      const csrfResult = await csrfResponse.json();
      if (!csrfResponse.ok || !csrfResult.success) {
        throw new Error('Could not retrieve CSRF token.');
      }

      // Terminate the actual PHP session.
      const response = await fetch(AUTH_URL, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfResult.data.csrf_token
        },
        body: JSON.stringify({
          action: 'logout'
        })
      });

      const rawResponse = await response.text();

let result;

try {
  result = JSON.parse(rawResponse);
} catch (error) {

  console.error('HTTP Status:', response.status);
  console.error('Backend Response:', rawResponse);

  throw new Error(
    'Invalid backend response. Check the browser console.'
  );
}
      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to sign out.'
        );  
      }

      // Remove frontend authentication markers.
      sessionStorage.removeItem('sintalaRole');
      sessionStorage.removeItem('sintalaUser');
      localStorage.removeItem('sintala-fallback-session');
      window.location.replace('login.html');
    } 

    catch (error) {
      console.error('Super Admin logout error:', error);
      toast(
        error.message || 'Unable to sign out. Please try again.'
      );
    } 
    finally {
      button.disabled = false;
    }
  });
  $('#todayDate').textContent=new Date().toLocaleDateString('en-PH',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
  render();
  await loadSuperAdminAccounts();
})();