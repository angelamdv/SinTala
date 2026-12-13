
    <?php
    require_once __DIR__ . "/../middleware/auth_middleware.php";
    require_once __DIR__ . "/../helpers/supabase_request.php";

    // HELPER: VALIDATE UUID
    function isValidUUID($value) {
        return is_string($value) &&
            preg_match(
                '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i',
                $value
            );
    }

    // GET REQUESTS
    if ($_SERVER["REQUEST_METHOD"] === "GET") {
        $action = $_GET["action"] ?? "";
        if ($action === "csrf") {
            if (empty($_SESSION["csrf_token"])) {
                $_SESSION["csrf_token"] = bin2hex(random_bytes(32));
            }
            jsonResponse(true, "CSRF token generated.", [
                "csrf_token" => $_SESSION["csrf_token"]
            ]);
        }

    if ($action === "me") {
        $user = requireLogin();
        jsonResponse(
            true,
            "User session found.",
            $user
        );
    }

    if ($action === "student-profile") {
        $user = requireRole(["student"]);
        $result = supabaseRequest(
            "GET",
            "students?select=id,user_id,student_number,date_of_birth,"
            . "first_name,middle_name,last_name,gender,address,phone,"
            . "guardian_name,guardian_phone,year_level,program"
            . "&user_id=eq." . rawurlencode($user["id"])
            . "&limit=1"
        );

        $students = $result["data"];

        if (!is_array($students) || empty($students)) {
            jsonResponse(
                false,
                "Student profile not found.",
                null,
                404
            );
        }

        jsonResponse(
            true,
            "Student profile retrieved successfully.",
            $students[0]
        );
    }

        jsonResponse(false, "Invalid GET action.", null, 400);
    }

    // POST REQUESTS
    if ($_SERVER["REQUEST_METHOD"] !== "POST") {
        jsonResponse(false, "Method not allowed.", null, 405);
    }

    $input = json_decode(file_get_contents("php://input"), true);

    if (!is_array($input)) {
        jsonResponse(false, "Invalid JSON request.", null, 400);
    }

    $action = $input["action"] ?? "";

    // CSRF VALIDATION
    $csrfToken = $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "";

    if (
        empty($_SESSION["csrf_token"]) ||
        !hash_equals($_SESSION["csrf_token"], $csrfToken)
    ) {
        jsonResponse(false, "Invalid or missing CSRF token.", null, 403);
    }

    try {
        // LOGIN
        if ($action === "login") {
            $loginType = trim($input["login_type"] ?? "");
            $password = $input["password"] ?? "";

            if ($password === "") {
                jsonResponse(false, "Password is required.", null, 422);
            }

            $account = null;

            if ($loginType === "student") {
                $studentNumber = trim($input["student_number"] ?? "");
                $birthday = trim($input["birthday"] ?? "");

                if ($studentNumber === "" || $birthday === "") {
                    jsonResponse(false, "Student Number, Birthday, and Password are required.", null, 422);
                }

                $date = DateTime::createFromFormat("!Y-m-d", $birthday);

                if (!$date || $date->format("Y-m-d") !== $birthday) {
                    jsonResponse(false, "Please enter a valid birthday.", null, 422);
                }

                $studentResult = supabaseRequest(
                    "GET",
                    "students?select=user_id"
                    . "&student_number=eq." . rawurlencode($studentNumber)
                    . "&date_of_birth=eq." . rawurlencode($birthday)
                    . "&limit=1"
                );

                $students = $studentResult["data"];

                if (
                    !is_array($students) ||
                    empty($students) ||
                    empty($students[0]["user_id"])
                ) {
                    jsonResponse(false, "Invalid Student Number, Birthday, or Password.", null, 401);
                }

                $userResult = supabaseRequest(
                    "GET",
                    "users?select=id,full_name,email,password_hash,role,status,department,session_version"
                    . "&id=eq." . rawurlencode($students[0]["user_id"])
                    . "&limit=1"
                );

                $users = $userResult["data"];

                if (!is_array($users) || empty($users)) {
                    jsonResponse(false, "Invalid Student Number, Birthday, or Password.", null, 401);
                }

                $account = $users[0];

                if ($account["role"] !== "student") {
                    jsonResponse(false, "Invalid login method.", null, 403);
                }
            }

            elseif ($loginType === "faculty") {
                $email = trim($input["email"] ?? "");
                if ($email === "") {
                    jsonResponse(false, "Email and Password are required.", null, 422);
                }
                if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    jsonResponse(false, "Please enter a valid email address.", null, 422);
                }
                $result = supabaseRequest(
                    "GET",
                    "users?select=id,full_name,email,password_hash,role,status,department,session_version"
                    . "&email=eq." . rawurlencode($email)
                    . "&limit=1"
                );

                // Enforce the required faculty email domain.
                if (
                    ($_SESSION["user"]["role"] ?? "") === "teacher" &&
                    !preg_match('/@pup\.edu\.ph$/iD', $email)
                ) {
                    jsonResponse(
                        false,
                        "Faculty email must end with @pup.edu.ph.",
                        null,
                        422
                    );
                }

                $users = $result["data"];
                if (!is_array($users) || empty($users)) {
                    jsonResponse(false, "Invalid email or password.", null, 401);
                }
                $account = $users[0];
                if (!in_array($account["role"], ["super_admin", "admin", "teacher"], true)) {
                    jsonResponse(false, "Invalid login method.", null, 403);
                }
            }

            else {
                jsonResponse(false, "Please select a valid login method.", null, 422);
            }

            if (!password_verify($password, $account["password_hash"])) {
                jsonResponse(
                    false,
                    ($loginType === "student")
                        ? "Invalid Student Number, Birthday, or Password."
                        : "Invalid email or password.",
                    null,
                    401
                );
            }

            if ($account["status"] !== "active") {
                jsonResponse(false, "Your account is inactive. Please contact the Super Administrator.", null, 403);
            }

            session_regenerate_id(true);

$_SESSION["user"] = [
    "id" => $account["id"],
    "full_name" => $account["full_name"],
    "email" => $account["email"],
    "role" => $account["role"],
    "department" => $account["department"]
];

// Store the session version at the time of login.
$_SESSION["session_version"] = (int) $account["session_version"];

            $_SESSION["csrf_token"] = bin2hex(random_bytes(32));

            jsonResponse(true, "Login successful.", [
                "user" => $_SESSION["user"],
                "csrf_token" => $_SESSION["csrf_token"]
            ]);
        }

        // RETRIEVE SUPER ADMIN ACCOUNT DIRECTORY
// SUPER ADMIN ONLY
if ($action === "get-superadmin-accounts") {

    requireRole(["super_admin"]);

    // Retrieve faculty and admin accounts together.
    $staffResult = supabaseRequest(
    "GET",
    "users?select=id,full_name,first_name,middle_name,last_name,email,department,role,status"
    . "&role=in.(teacher,admin)"
    . "&order=full_name.asc"
);

    // Retrieve students with their linked account information.
    $studentResult = supabaseRequest(
        "GET",
        "students?select=id,user_id,student_number,date_of_birth,"
        . "first_name,middle_name,last_name,year_level,program,"
        . "users(email,status)"
        . "&order=last_name.asc,first_name.asc"
    );

    $faculty = [];
    $admins = [];
    $students = [];

    foreach ($staffResult["data"] ?? [] as $account) {

        if ($account["role"] === "teacher") {
            $faculty[] = $account;
        }

        if ($account["role"] === "admin") {
            $admins[] = $account;
        }
    }

    foreach ($studentResult["data"] ?? [] as $student) {

        $student["email"] =
            $student["users"]["email"] ?? null;

        $student["status"] =
            $student["users"]["status"] ?? null;

        unset($student["users"]);

        $students[] = $student;
    }

    jsonResponse(
        true,
        "Super Admin accounts retrieved successfully.",
        [
            "faculty" => $faculty,
            "admins" => $admins,
            "students" => $students
        ]
    );
}

        // GET ACTIVE FACULTY ACCOUNTS
        // SUPER ADMIN ONLY
        if ($action === "get-faculty") {

            requireRole(["super_admin"]);

            $result = supabaseRequest(
                "GET",
                "users?select=id,full_name,email,department,role,status"
                . "&role=eq.teacher"
                . "&status=eq.active"
                . "&order=full_name.asc"
            );

            jsonResponse(true, "Faculty accounts retrieved successfully.", $result["data"]);
        }

        // PROMOTE FACULTY TO ADMIN
        // SUPER ADMIN ONLY
        if ($action === "promote-faculty") {
            requireRole(["super_admin"]);
            $userId = trim($input["user_id"] ?? "");

            if (!isValidUUID($userId)) {
                jsonResponse(false, "Invalid Faculty account ID.", null, 422);
            }

            $result = supabaseRequest(
                "GET",
                "users?select=id,full_name,email,role,status,department&id=eq."
                . rawurlencode($userId) . "&limit=1"
            );

            $accounts = $result["data"];

            if (!is_array($accounts) || empty($accounts)) {
                jsonResponse(false, "Faculty account not found.", null, 404);
            }

            $faculty = $accounts[0];

            if ($faculty["role"] !== "teacher") {
                jsonResponse(false, "Only Faculty accounts can be promoted.", null, 403);
            }

            if ($faculty["status"] !== "active") {
                jsonResponse(false, "Only active Faculty accounts can be promoted.", null, 403);
            }

            supabaseRequest(
                "PATCH",
                "users?id=eq." . rawurlencode($userId),
                [
                    "role" => "admin",
                    "updated_at" => date("c")
                ]
            );

            jsonResponse(true, "Faculty member successfully promoted to Admin.", [
                "id" => $faculty["id"],
                "full_name" => $faculty["full_name"],
                "email" => $faculty["email"],
                "role" => "admin",
                "status" => "active",
                "department" => $faculty["department"]
            ]);
        }

        // GET ACTIVE ADMIN ACCOUNTS
        // SUPER ADMIN ONLY
        if ($action === "get-admins") {
            requireRole(["super_admin"]);
            $result = supabaseRequest(
                "GET",
                "users?select=id,full_name,email,department,role,status"
                . "&role=eq.admin"
                . "&status=eq.active"
                . "&order=full_name.asc"
            );
            jsonResponse(true, "Admin accounts retrieved successfully.", $result["data"]);
        }

        // DEMOTE ADMIN TO FACULTY
        // SUPER ADMIN ONLY
        if ($action === "demote-admin") {
            requireRole(["super_admin"]);
            $userId = trim($input["user_id"] ?? "");
            if (!isValidUUID($userId)) {
                jsonResponse(false, "Invalid Admin account ID.", null, 422);
            }
            $result = supabaseRequest(
                "GET",
                "users?select=id,full_name,email,role,status,department&id=eq."
                . rawurlencode($userId) . "&limit=1"
            );

            $accounts = $result["data"];
            if (!is_array($accounts) || empty($accounts)) {
                jsonResponse(false, "Admin account not found.", null, 404);
            }

            $admin = $accounts[0];
            if ($admin["role"] !== "admin") {
                jsonResponse(false, "Only Admin accounts can be demoted.", null, 403);
            }

            if ($admin["status"] !== "active") {
                jsonResponse(false, "Only active Admin accounts can be demoted.", null, 403);
            }

            supabaseRequest(
                "PATCH",
                "users?id=eq." . rawurlencode($userId),
                [
                    "role" => "teacher",
                    "updated_at" => date("c")
                ]
            );

            jsonResponse(true, "Admin successfully demoted to Faculty.", [
                "id" => $admin["id"],
                "full_name" => $admin["full_name"],
                "email" => $admin["email"],
                "role" => "teacher",
                "status" => "active",
                "department" => $admin["department"]
            ]);
        }

        // GET STUDENT ACCOUNTS
        // SUPER ADMIN ONLY
        if ($action === "get-students") {
    requireRole(["super_admin", "admin"]);
            $result = supabaseRequest(
                "GET",
                "students?select=id,user_id,student_number,date_of_birth,"
                . "first_name,middle_name,last_name,gender,address,phone,"
                . "guardian_name,guardian_phone,year_level,program"
                . "&order=last_name.asc,first_name.asc"
            );

            $students = $result["data"];

            if (!is_array($students)) {
                $students = [];
            }

            foreach ($students as &$student) {
                $student["email"] = null;
                $student["status"] = null;
                if (!empty($student["user_id"])) {
                    $userResult = supabaseRequest(
                        "GET",
                        "users?select=email,status&id=eq."
. rawurlencode($student["user_id"])
. "&role=eq.student"
. "&limit=1"
                    );
                    $users = $userResult["data"];
                    if (is_array($users) && !empty($users)) {
                        $student["email"] = $users[0]["email"];
                        $student["status"] = $users[0]["status"];
                    }
                }
            }
            unset($student);
            jsonResponse(true, "Student accounts retrieved successfully.", $students);
        }

        // ASSIGN / UPDATE STUDENT INFORMATION
        // SUPER ADMIN ONLY
        if ($action === "assign-student-info") {
    requireRole(["super_admin", "admin"]);
            $studentId = trim($input["student_id"] ?? "");
            $studentNumber = trim($input["student_number"] ?? "");
            $birthday = trim($input["birthday"] ?? "");

            if (!isValidUUID($studentId)) {
                jsonResponse(false, "Invalid student record ID.", null, 422);
            }
            if ($studentNumber === "" || $birthday === "") {
                jsonResponse(false, "Student Number and Birthday are required.", null, 422);
            }
            if (strlen($studentNumber) > 100) {
                jsonResponse(false, "Student Number is too long.", null, 422);
            }
            $date = DateTime::createFromFormat("!Y-m-d", $birthday);

            if (!$date || $date->format("Y-m-d") !== $birthday) {
                jsonResponse(false, "Please enter a valid birthday.", null, 422);
            }

            // Optional student information fields.
            $optionalFields = [
                "gender",
                "address",
                "phone",
                "guardian_name",
                "guardian_phone",
                "year_level",
                "program"
            ];

            $studentData = [
                "student_number" => $studentNumber,
                "date_of_birth" => $birthday,
                "updated_at" => date("c")
            ];

            foreach ($optionalFields as $field) {

    // Preserve existing information if the field is not submitted.
    if (!array_key_exists($field, $input)) {
        continue;
    }

    $value = $input[$field];
                if (!is_string($value)) {
                    jsonResponse(false, "Invalid value for " . $field . ".", null, 422);
                }
                $value = trim($value);
                if ($field !== "address" && strlen($value) > 255) {
                    jsonResponse(false, ucfirst(str_replace("_", " ", $field)) . " must not exceed 255 characters.", null, 422);
                }
                $studentData[$field] = ($value === "") ? null : $value;
            }

            // Verify student record exists.
            $studentResult = supabaseRequest(
                "GET",
                "students?select=id,user_id,first_name,middle_name,last_name"
                . "&id=eq." . rawurlencode($studentId)
                . "&limit=1"
            );

            $studentRecords = $studentResult["data"];

            if (!is_array($studentRecords) || empty($studentRecords)) {
                jsonResponse(false, "Student record not found.", null, 404);
            }

            $student = $studentRecords[0];

            if (empty($student["user_id"])) {
                jsonResponse(false, "This student record has no linked user account.", null, 409);
            }

            // Check whether the Student Number belongs to another student.
            $duplicateResult = supabaseRequest(
                "GET",
                "students?select=id"
                . "&student_number=eq." . rawurlencode($studentNumber)
                . "&id=neq." . rawurlencode($studentId)
                . "&limit=1"
            );

            if (!empty($duplicateResult["data"])) {
                jsonResponse(false, "This Student Number is already assigned to another student.", null, 409);
            }

            // Update student information.
            supabaseRequest(
                "PATCH",
                "students?id=eq." . rawurlencode($studentId),
                $studentData
            );

            jsonResponse(true, "Student information updated successfully.", [
                "student_id" => $studentId,
                "user_id" => $student["user_id"],
                "student_number" => $studentNumber,
                "date_of_birth" => $birthday,
                "first_name" => $student["first_name"],
                "middle_name" => $student["middle_name"],
                "last_name" => $student["last_name"],
                "gender" => $studentData["gender"] ?? null,
                "address" => $studentData["address"] ?? null,
                "phone" => $studentData["phone"] ?? null,
                "guardian_name" => $studentData["guardian_name"] ?? null,
                "guardian_phone" => $studentData["guardian_phone"] ?? null,
                "year_level" => $studentData["year_level"] ?? null,
                "program" => $studentData["program"] ?? null
            ]);
        }

        // ==========================================
// CREATE SYSTEM BACKUP
// SUPER ADMIN ONLY
// ==========================================

if ($action === "create-system-backup") {

    $user = requireRole(["super_admin"]);

    header("Cache-Control: no-store, private");
    header("Pragma: no-cache");

    try {

        $result = supabaseRequest(
            "POST",
            "rpc/create_system_backup",
            [
                "p_user_id" => $user["id"]
            ]
        );

        $backup = $result["data"] ?? null;

        if (
            !is_array($backup) ||
            ($backup["application"] ?? "") !== "SINTALA" ||
            ($backup["schema_version"] ?? null) !== 1 ||
            !isset($backup["tables"]) ||
            !isset($backup["record_counts"])
        ) {
            jsonResponse(
                false,
                "Unable to verify the generated backup.",
                null,
                500
            );
        }

        jsonResponse(
            true,
            "System backup created successfully.",
            $backup
        );

    } catch (Exception $error) {

        error_log("System backup operation failed.");

        jsonResponse(
            false,
            "Unable to create the system backup.",
            null,
            500
        );
    }
}


// ==========================================
// RESTORE SYSTEM BACKUP
// SUPER ADMIN ONLY
// ==========================================

if ($action === "restore-system-backup") {

    $user = requireRole(["super_admin"]);

    header("Cache-Control: no-store, private");
    header("Pragma: no-cache");

    // Require explicit restoration confirmation.
    if (($input["confirm_restore"] ?? false) !== true) {

        jsonResponse(
            false,
            "Explicit restoration confirmation is required.",
            null,
            422
        );
    }

    $backup = $input["backup"] ?? null;

    // Validate the backup structure.
    if (
        !is_array($backup) ||
        ($backup["application"] ?? "") !== "SINTALA" ||
        ($backup["backup_type"] ?? "") !== "application_data" ||
        ($backup["schema_version"] ?? null) !== 1 ||
        ($backup["table_count"] ?? null) !== 15 ||
        !isset($backup["tables"]) ||
        !is_array($backup["tables"]) ||
        !isset($backup["record_counts"]) ||
        !is_array($backup["record_counts"])
    ) {

        jsonResponse(
            false,
            "Invalid or unsupported SINTALA backup file.",
            null,
            422
        );
    }

    // Limit backup payload to 10 MB.
    $encodedBackup = json_encode($backup);

    if ($encodedBackup === false) {

        jsonResponse(
            false,
            "Invalid backup data.",
            null,
            422
        );
    }

    if (strlen($encodedBackup) > 10 * 1024 * 1024) {

        jsonResponse(
            false,
            "Backup files must be 10 MB or smaller.",
            null,
            413
        );
    }

    $allowedTables = [
        "users",
        "students",
        "subjects",
        "curriculum_subjects",
        "curriculum_prerequisites",
        "subject_prerequisites",
        "classes",
        "enrollments",
        "class_assessments",
        "grades",
        "faculty_availability",
        "appointments",
        "interventions",
        "notifications",
        "academic_standing_tracking"
    ];

    if (
        count($backup["tables"]) !== count($allowedTables) ||
        count($backup["record_counts"]) !== count($allowedTables)
    ) {

        jsonResponse(
            false,
            "Invalid number of backup tables.",
            null,
            422
        );
    }

    // Verify all required tables and record counts.
    foreach ($allowedTables as $table) {

        $rows = $backup["tables"][$table] ?? null;

        if (
            !is_array($rows) ||
            array_values($rows) !== $rows
        ) {

            jsonResponse(
                false,
                "Missing or invalid backup table: " . $table,
                null,
                422
            );
        }

        $expectedCount =
            $backup["record_counts"][$table] ?? null;

        if (
            !is_int($expectedCount) ||
            $expectedCount !== count($rows)
        ) {

            jsonResponse(
                false,
                "Backup record count mismatch: " . $table,
                null,
                422
            );
        }

        foreach ($rows as $row) {

            if (!is_array($row)) {

                jsonResponse(
                    false,
                    "Invalid backup record in " . $table,
                    null,
                    422
                );
            }

            if (
                array_key_exists("password", $row) ||
                array_key_exists("password_hash", $row)
            ) {

                jsonResponse(
                    false,
                    "Backup files must not contain credentials.",
                    null,
                    422
                );
            }
        }
    }

    // Execute the transactional restoration.
    try {

        $result = supabaseRequest(
            "POST",
            "rpc/restore_system_backup",
            [
                "p_user_id" => $user["id"],
                "p_backup" => $backup
            ]
        );

        $summary = $result["data"] ?? null;

        if (
            !is_array($summary) ||
            !isset($summary["restored_tables"]) ||
            !isset($summary["tracking_recalculated"]) ||
            ($summary["records_deleted"] ?? null) !== 0 ||
            ($summary["user_accounts_preserved"] ?? false) !== true
        ) {

            jsonResponse(
                false,
                "Unable to confirm restoration results. "
                . "Verify the database before retrying.",
                null,
                500
            );
        }

        jsonResponse(
            true,
            "System backup restored successfully.",
            $summary
        );

    } catch (Exception $error) {

        error_log("System restoration operation failed.");

        jsonResponse(
            false,
            "Restoration could not be confirmed. "
            . "Verify the database before retrying.",
            null,
            500
        );
    }
}

// CREATE USER
if ($action === "create-user") {

    $creator = requireRole(["super_admin", "admin"]);

    // Retrieve submitted information.
    $firstName = trim($input["first_name"] ?? "");
    $middleName = trim($input["middle_name"] ?? "");
    $lastName = trim($input["last_name"] ?? "");
    $email = strtolower(trim($input["email"] ?? ""));
    $password = $input["password"] ?? "";
    $role = trim($input["role"] ?? "");
    $department = trim($input["department"] ?? "");

    // Validate required fields.
    if (
        $firstName === "" ||
        $lastName === "" ||
        $email === "" ||
        $password === "" ||
        $role === ""
    ) {
        jsonResponse(
            false,
            "Please complete all required fields.",
            null,
            422
        );
    }

    // Validate name lengths.
    if (
        mb_strlen($firstName) > 100 ||
        mb_strlen($middleName) > 100 ||
        mb_strlen($lastName) > 100
    ) {
        jsonResponse(
            false,
            "Each name field must not exceed 100 characters.",
            null,
            422
        );
    }

    // Store an empty middle name as NULL.
    $middleName = $middleName === "" ? null : $middleName;

    // Construct the full name.
    $fullName = implode(" ", array_filter(
        [$firstName, $middleName, $lastName],
        function ($part) {
            return $part !== null && $part !== "";
        }
    ));

    if (mb_strlen($fullName) > 150) {
        jsonResponse(
            false,
            "Full name must not exceed 150 characters.",
            null,
            422
        );
    }

    // Validate account role.
    if ($role === "admin") {
        jsonResponse(
            false,
            "Admin accounts can only be created through Faculty promotion.",
            null,
            403
        );
    }

    if (!in_array($role, ["teacher", "student"], true)) {
        jsonResponse(
            false,
            "Invalid account role.",
            null,
            422
        );
    }

    // Admins can only create Student accounts.
    if (
        $creator["role"] === "admin" &&
        $role !== "student"
    ) {
        jsonResponse(
            false,
            "Admins are only allowed to create Student accounts.",
            null,
            403
        );
    }

    // Validate email format.
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(
            false,
            "Please enter a valid email address.",
            null,
            422
        );
    }

    // Retrieve the email domain.
    $emailDomain = substr(
        strrchr($email, "@"),
        1
    );

    // Students must use Gmail.
    if (
        $role === "student" &&
        $emailDomain !== "gmail.com"
    ) {
        jsonResponse(
            false,
            "Student accounts must use an @gmail.com email address.",
            null,
            422
        );
    }

    // Faculty must use their institutional email.
    if (
        $role === "teacher" &&
        $emailDomain !== "pup.edu.ph"
    ) {
        jsonResponse(
            false,
            "Faculty accounts must use an @pup.edu.ph email address.",
            null,
            422
        );
    }

    // Validate password.
    if (strlen($password) < 8) {
        jsonResponse(
            false,
            "Password must contain at least 8 characters.",
            null,
            422
        );
    }

    // Validate Faculty department.
    if ($role === "teacher" && $department === "") {
        jsonResponse(
            false,
            "Department is required for Faculty accounts.",
            null,
            422
        );
    }

    if (mb_strlen($department) > 150) {
        jsonResponse(
            false,
            "Department must not exceed 150 characters.",
            null,
            422
        );
    }

    // Check whether the email already exists.
    $existing = supabaseRequest(
        "GET",
        "users?select=id&email=eq."
        . rawurlencode($email)
        . "&limit=1"
    );

    if (!empty($existing["data"])) {
        jsonResponse(
            false,
            "An account with this email already exists.",
            null,
            409
        );
    }

    // Hash the password.
    $passwordHash = password_hash(
        $password,
        PASSWORD_DEFAULT
    );

    // =================================
    // CREATE STUDENT ACCOUNT
    // =================================

    if ($role === "student") {

        $created = supabaseRequest(
            "POST",
            "rpc/create_student_account_v2",
            [
                "p_first_name" => $firstName,
                "p_middle_name" => $middleName,
                "p_last_name" => $lastName,
                "p_email" => $email,
                "p_password_hash" => $passwordHash,
                "p_status" => "active"
            ]
        );

        jsonResponse(
            true,
            "Student account and linked student record created successfully. Student Number and Birthday must be assigned by the Super Admin before the student can log in.",
            $created["data"],
            201
        );
    }

    // =================================
    // CREATE FACULTY ACCOUNT
    // =================================

    $newUser = [
        "full_name" => $fullName,
        "first_name" => $firstName,
        "middle_name" => $middleName,
        "last_name" => $lastName,
        "email" => $email,
        "password_hash" => $passwordHash,
        "role" => "teacher",
        "status" => "active",
        "department" => $department,
        "created_at" => date("c"),
        "updated_at" => date("c")
    ];

    $created = supabaseRequest(
        "POST",
        "users?select=id,full_name,first_name,middle_name,last_name,email,role,status,department",
        $newUser,
        "return=representation"
    );

    jsonResponse(
        true,
        "Faculty account created successfully.",
        $created["data"],
        201
    );
}

// ACTIVATE OR DEACTIVATE USER ACCOUNT
// SUPER ADMIN: MANAGE STUDENT, FACULTY, AND ADMIN ACCOUNTS
// ADMIN: MANAGE STUDENT ACCOUNTS ONLY
if ($action === "update-user-status") {

    $actor = requireRole(["super_admin", "admin"]);

    $userId = $input["user_id"] ?? "";
    $newStatus = $input["status"] ?? "";

    // Validate submitted information.
    if (!is_string($userId) || !is_string($newStatus)) {
        jsonResponse(
            false,
            "Invalid account information.",
            null,
            422
        );
    }

    $userId = trim($userId);
    $newStatus = trim($newStatus);

    if (!isValidUUID($userId)) {
        jsonResponse(
            false,
            "Invalid account ID.",
            null,
            422
        );
    }

    if (!in_array($newStatus, ["active", "inactive"], true)) {
        jsonResponse(
            false,
            "Invalid account status.",
            null,
            422
        );
    }

    // Retrieve the target account.
    $result = supabaseRequest(
        "GET",
        "users?select=id,full_name,role,status"
        . "&id=eq." . rawurlencode($userId)
        . "&limit=1"
    );

    $accounts = $result["data"] ?? [];

    if (!is_array($accounts) || count($accounts) !== 1) {
        jsonResponse(
            false,
            "Account not found.",
            null,
            404
        );
    }

    $account = $accounts[0];
    // Admins may only manage student accounts.
if (
    $actor["role"] === "admin" &&
    $account["role"] !== "student"
) {
    jsonResponse(
        false,
        "Administrators may only manage student accounts.",
        null,
        403
    );
}

    // Protect the Super Admin account.
    if (!in_array(
        $account["role"],
        ["student", "teacher", "admin"],
        true
    )) {
        jsonResponse(
            false,
            "The status of this account cannot be modified.",
            null,
            403
        );
    }

    // Prevent unnecessary status changes.
    if ($account["status"] === $newStatus) {
        jsonResponse(
            false,
            "The account is already " . $newStatus . ".",
            null,
            409
        );
    }

    // Update the account status.
    $updated = supabaseRequest(
        "PATCH",
        "users?id=eq." . rawurlencode($userId)
        . "&role=eq." . rawurlencode($account["role"])
        . "&status=eq." . rawurlencode($account["status"])
        . "&select=id,full_name,role,status",
        [
            "status" => $newStatus,
            "updated_at" => date("c")
        ],
        "return=representation"
    );

    // Verify that exactly one account was updated.
    if (
        !is_array($updated["data"] ?? null) ||
        count($updated["data"]) !== 1
    ) {
        jsonResponse(
            false,
            "Account information has changed. Please try again.",
            null,
            409
        );
    }

    jsonResponse(
        true,
        $newStatus === "active"
            ? "Account activated successfully."
            : "Account deactivated successfully.",
        $updated["data"][0]
    );
}

// RESET USER PASSWORD
// SUPER ADMIN: MANAGE STUDENT, FACULTY, AND ADMIN ACCOUNTS
// ADMIN: MANAGE STUDENT ACCOUNTS ONLY
if ($action === "reset-user-password") {

    $actor = requireRole(["super_admin", "admin"]);

    // Retrieve submitted information.
    $userId = $input["user_id"] ?? "";
    $newPassword = $input["new_password"] ?? "";
    $confirmPassword = $input["confirm_password"] ?? "";

    // Validate submitted data types.
    if (
        !is_string($userId) ||
        !is_string($newPassword) ||
        !is_string($confirmPassword)
    ) {
        jsonResponse(
            false,
            "Invalid password information.",
            null,
            422
        );
    }

    $userId = trim($userId);

    // Validate account ID.
    if (!isValidUUID($userId)) {
        jsonResponse(
            false,
            "Invalid account ID.",
            null,
            422
        );
    }

    // Validate password requirements.
    if (
        mb_strlen($newPassword) < 8 ||
        strlen($newPassword) > 72 ||
        strpos($newPassword, "\0") !== false
    ) {
        jsonResponse(
            false,
            "New password must contain at least 8 characters and must not exceed 72 bytes.",
            null,
            422
        );
    }

    // Verify that both passwords match.
    if ($newPassword !== $confirmPassword) {
        jsonResponse(
            false,
            "The passwords do not match.",
            null,
            422
        );
    }

    // Retrieve the target account.
    $result = supabaseRequest(
        "GET",
        "users?select=id,full_name,role,password_hash"
        . "&id=eq." . rawurlencode($userId)
        . "&limit=1"
    );

    $accounts = $result["data"] ?? [];

    if (!is_array($accounts) || count($accounts) !== 1) {
        jsonResponse(
            false,
            "Account not found.",
            null,
            404
        );
    }

    $account = $accounts[0];
    // Admins may only reset student passwords.
if (
    $actor["role"] === "admin" &&
    $account["role"] !== "student"
) {
    jsonResponse(
        false,
        "Administrators may only reset student passwords.",
        null,
        403
    );
}

    // Protect the Super Admin account.
    if (!in_array(
        $account["role"],
        ["student", "teacher", "admin"],
        true
    )) {
        jsonResponse(
            false,
            "The password of this account cannot be reset.",
            null,
            403
        );
    }

    // Prevent reuse of the existing password.
    if (password_verify(
        $newPassword,
        $account["password_hash"]
    )) {
        jsonResponse(
            false,
            "The new password must be different from the existing password.",
            null,
            422
        );
    }

    // Securely hash the new password.
    $passwordHash = password_hash(
        $newPassword,
        PASSWORD_DEFAULT
    );

    if ($passwordHash === false) {
        throw new RuntimeException(
            "Unable to hash password."
        );
    }

    // Update only the password and modification timestamp.
    $updated = supabaseRequest(
        "PATCH",
        "users?id=eq." . rawurlencode($userId)
        . "&role=eq." . rawurlencode($account["role"])
        . "&password_hash=eq."
        . rawurlencode($account["password_hash"])
        . "&select=id,full_name,role",
        [
            "password_hash" => $passwordHash,
            "updated_at" => date("c")
        ],
        "return=representation"
    );

    // Verify that exactly one account was updated.
    if (
        !is_array($updated["data"] ?? null) ||
        count($updated["data"]) !== 1
    ) {
        jsonResponse(
            false,
            "Account information has changed. Please try again.",
            null,
            409
        );
    }

    // Return only non-sensitive account information.
    jsonResponse(
        true,
        "Password reset successfully.",
        [
            "user_id" => $account["id"],
            "full_name" => $account["full_name"],
            "role" => $account["role"]
        ]
    );
}

// UPDATE USER ACCOUNT
// SUPER ADMIN: MANAGE STUDENT, FACULTY, AND ADMIN ACCOUNTS
// ADMIN: MANAGE STUDENT ACCOUNTS ONLY
if ($action === "update-user") {

    $actor = requireRole(["super_admin", "admin"]);

    $allowedFields = [
        "action",
        "user_id",
        "first_name",
        "middle_name",
        "last_name",
        "email",
        "department"
    ];

    // Prevent modification of unauthorized fields.
    foreach ($input as $key => $value) {

        if (!in_array($key, $allowedFields, true)) {
            jsonResponse(
                false,
                "This account field cannot be modified.",
                null,
                422
            );
        }

        if (!is_string($value)) {
            jsonResponse(
                false,
                "Invalid account information.",
                null,
                422
            );
        }
    }

    // Retrieve submitted information.
    $userId = trim($input["user_id"] ?? "");
    $firstName = trim($input["first_name"] ?? "");
    $middleName = trim($input["middle_name"] ?? "");
    $lastName = trim($input["last_name"] ?? "");
    $email = strtolower(trim($input["email"] ?? ""));
    $department = trim($input["department"] ?? "");

    // Validate account ID.
    if (!isValidUUID($userId)) {
        jsonResponse(
            false,
            "Invalid account ID.",
            null,
            422
        );
    }

    // Validate required fields.
    if (
        $firstName === "" ||
        $lastName === "" ||
        $email === ""
    ) {
        jsonResponse(
            false,
            "First name, last name, and email are required.",
            null,
            422
        );
    }

    // Validate name lengths.
    if (
        mb_strlen($firstName) > 100 ||
        mb_strlen($middleName) > 100 ||
        mb_strlen($lastName) > 100
    ) {
        jsonResponse(
            false,
            "Each name field must not exceed 100 characters.",
            null,
            422
        );
    }

    $fullName = implode(" ", array_filter(
        [$firstName, $middleName, $lastName],
        function ($value) {
            return $value !== "";
        }
    ));

    if (mb_strlen($fullName) > 150) {
        jsonResponse(
            false,
            "Full name must not exceed 150 characters.",
            null,
            422
        );
    }

    // Validate email format.
    if (
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        strlen($email) > 255
    ) {
        jsonResponse(
            false,
            "Please enter a valid email address.",
            null,
            422
        );
    }

    // Retrieve the target account.
    $result = supabaseRequest(
        "GET",
        "users?select=id,role"
        . "&id=eq." . rawurlencode($userId)
        . "&limit=1"
    );

    $accounts = $result["data"] ?? [];

    if (empty($accounts)) {
        jsonResponse(
            false,
            "Account not found.",
            null,
            404
        );
    }

    $account = $accounts[0];
    $role = $account["role"];

// Admins may only edit student accounts.
if (
    $actor["role"] === "admin" &&
    $role !== "student"
) {
    jsonResponse(
        false,
        "Administrators may only edit student accounts.",
        null,
        403
    );
}

    // Protect the Super Admin account.
    if (!in_array($role, ["student", "teacher", "admin"], true)) {
        jsonResponse(
            false,
            "This account cannot be edited.",
            null,
            403
        );
    }

    $emailDomain = substr(strrchr($email, "@"), 1);

    // Validate Student email.
    if ($role === "student" && $emailDomain !== "gmail.com") {
        jsonResponse(
            false,
            "Student accounts must use an @gmail.com email address.",
            null,
            422
        );
    }

    // Validate Faculty and Admin information.
    if (in_array($role, ["teacher", "admin"], true)) {

        if ($emailDomain !== "pup.edu.ph") {
            jsonResponse(
                false,
                "Faculty and Admin accounts must use an @pup.edu.ph email address.",
                null,
                422
            );
        }

        if ($department === "") {
            jsonResponse(
                false,
                "Department is required.",
                null,
                422
            );
        }

        if (mb_strlen($department) > 150) {
            jsonResponse(
                false,
                "Department must not exceed 150 characters.",
                null,
                422
            );
        }
    }

    // Check for duplicate email addresses.
    $existing = supabaseRequest(
        "GET",
        "users?select=id"
        . "&email=eq." . rawurlencode($email)
        . "&id=neq." . rawurlencode($userId)
        . "&limit=1"
    );

    if (!empty($existing["data"])) {
        jsonResponse(
            false,
            "An account with this email already exists.",
            null,
            409
        );
    }

    // Update account through the database function.
$updated = supabaseRequest(
    "POST",
    "rpc/update_managed_account",
    [
        "p_actor_id" => $actor["id"],
        "p_user_id" => $userId,
            "p_first_name" => $firstName,
            "p_middle_name" => $middleName === ""
                ? null
                : $middleName,
            "p_last_name" => $lastName,
            "p_email" => $email,
            "p_department" => $role === "student"
                ? null
                : $department
        ]
    );

    jsonResponse(
        true,
        "Account updated successfully.",
        $updated["data"]
    );
}

        // AUTHORIZE NEW ADMIN ACCOUNT
        // SUPER ADMIN ONLY
        if ($action === "authorize-admin") {
            requireRole(["super_admin"]);
            $userId = trim($input["user_id"] ?? "");
            if (!isValidUUID($userId)) {
                jsonResponse(false, "Invalid account ID.", null, 422);
            }

            $result = supabaseRequest(
                "GET",
                "users?select=id,full_name,email,role,status&id=eq."
                . rawurlencode($userId) . "&limit=1"
            );

            $accounts = $result["data"];

            if (!is_array($accounts) || empty($accounts)) {
                jsonResponse(false, "Account not found.", null, 404);
            }

            $account = $accounts[0];

            if ($account["role"] !== "admin") {
                jsonResponse(false, "This account is not an Admin account.", null, 403);
            }

            if ($account["status"] !== "inactive") {
                jsonResponse(false, "This Admin account is already active.", null, 409);
            }

            supabaseRequest(
                "PATCH",
                "users?id=eq." . rawurlencode($userId),
                [
                    "status" => "active",
                    "updated_at" => date("c")
                ]
            );

            jsonResponse(true, "Admin account authorized successfully.", [
                "id" => $account["id"],
                "full_name" => $account["full_name"],
                "email" => $account["email"],
                "role" => "admin",
                "status" => "active"
            ]);
        }

        // UPDATE OWN PROFILE
if ($action === "update-profile") {

    $user = requireRole(["student", "teacher", "admin"]);

    $allowedFields = [
        "action",
        "first",
        "middle",
        "last",
        "email",
        "mobile",
        "address"
    ];

    if (in_array($user["role"], ["teacher", "admin"], true)) {
        $allowedFields = [
            "action",
            "first",
            "last",
            "email"
        ];
    }

    foreach ($input as $key => $value) {
        if (!in_array($key, $allowedFields, true)) {
            jsonResponse(
                false,
                "This profile field cannot be modified.",
                null,
                422
            );
        }

        if (!is_string($value)) {
            jsonResponse(
                false,
                "Invalid profile information.",
                null,
                422
            );
        }
    }

    $first = trim($input["first"] ?? "");
    $middle = trim($input["middle"] ?? "");
    $last = trim($input["last"] ?? "");
    $email = strtolower(trim($input["email"] ?? ""));
    $mobile = trim($input["mobile"] ?? "");
    $address = trim($input["address"] ?? "");

    if ($first === "" || $last === "" || $email === "") {
        jsonResponse(
            false,
            "First name, last name, and email are required.",
            null,
            422
        );
    }

    if (
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        strlen($email) > 255
    ) {
        jsonResponse(
            false,
            "Please enter a valid email address.",
            null,
            422
        );
    }

    if (
        mb_strlen($first) > 100 ||
        mb_strlen($middle) > 100 ||
        mb_strlen($last) > 100
    ) {
        jsonResponse(
            false,
            "Name exceeds the allowed length.",
            null,
            422
        );
    }

    $fullName = implode(" ", array_filter(
        [$first, $middle, $last],
        function ($value) {
            return $value !== "";
        }
    ));

    if (mb_strlen($fullName) > 150) {
        jsonResponse(
            false,
            "Full name must not exceed 150 characters.",
            null,
            422
        );
    }

    if (
        mb_strlen($mobile) > 30 ||
        mb_strlen($address) > 1000
    ) {
        jsonResponse(
            false,
            "Mobile number or address is too long.",
            null,
            422
        );
    }

    if (
        $mobile !== "" &&
        !preg_match('/^[0-9+().\s-]+$/', $mobile)
    ) {
        jsonResponse(
            false,
            "Please enter a valid mobile number.",
            null,
            422
        );
    }

    try {
        $result = supabaseRequest(
            "POST",
            "rpc/update_own_profile",
            [
                "p_user_id" => $user["id"],
                "p_first_name" => $first,
                "p_middle_name" => $middle,
                "p_last_name" => $last,
                "p_email" => $email,
                "p_phone" => $mobile,
                "p_address" => $address
            ]
        );
    } catch (Exception $e) {

        if (
            stripos($e->getMessage(), "already in use") !== false ||
            stripos($e->getMessage(), "duplicate key") !== false
        ) {
            jsonResponse(
                false,
                "This email address is already in use.",
                null,
                409
            );
        }

        throw $e;
    }

    $updated = $result["data"];

    if (
        !is_array($updated) ||
        empty($updated["user"])
    ) {
        throw new RuntimeException(
            "Invalid profile update response."
        );
    }

    $_SESSION["user"] = $updated["user"];

    jsonResponse(
        true,
        "Profile updated successfully.",
        $updated
    );
}

// CHANGE OWN PASSWORD
if ($action === "change-password") {

    $user = requireRole(["student", "teacher", "admin"]);

    $currentPassword = $input["current_password"] ?? "";
    $newPassword = $input["new_password"] ?? "";
    $confirmPassword = $input["confirm_password"] ?? "";

    if (
        !is_string($currentPassword) ||
        !is_string($newPassword) ||
        !is_string($confirmPassword)
    ) {
        jsonResponse(
            false,
            "Invalid password information.",
            null,
            422
        );
    }

    if ($currentPassword === "") {
        jsonResponse(
            false,
            "Current password is required.",
            null,
            422
        );
    }

    if (
        mb_strlen($newPassword) < 8 ||
        strlen($newPassword) > 72 ||
        strpos($newPassword, "\0") !== false
    ) {
        jsonResponse(
            false,
            "New password must contain at least 8 characters and must not exceed 72 bytes.",
            null,
            422
        );
    }

    if ($newPassword !== $confirmPassword) {
        jsonResponse(
            false,
            "The new passwords do not match.",
            null,
            422
        );
    }

    $result = supabaseRequest(
        "GET",
        "users?select=id,password_hash,status,role"
        . "&id=eq." . rawurlencode($user["id"])
        . "&limit=1"
    );

    $accounts = $result["data"];

    if (!is_array($accounts) || count($accounts) !== 1) {
        jsonResponse(
            false,
            "Account could not be verified.",
            null,
            404
        );
    }

    $account = $accounts[0];

    if (
        $account["status"] !== "active" ||
        $account["role"] !== $user["role"]
    ) {
        jsonResponse(
            false,
            "Account is not authorized.",
            null,
            403
        );
    }

    if (!password_verify(
        $currentPassword,
        $account["password_hash"]
    )) {
        jsonResponse(
            false,
            "The current password is incorrect.",
            null,
            422
        );
    }

    if (password_verify(
        $newPassword,
        $account["password_hash"]
    )) {
        jsonResponse(
            false,
            "New password must be different from the current password.",
            null,
            422
        );
    }

    $passwordHash = password_hash(
        $newPassword,
        PASSWORD_DEFAULT
    );

    if ($passwordHash === false) {
        throw new RuntimeException(
            "Unable to hash password."
        );
    }

    $updated = supabaseRequest(
        "PATCH",
        "users?id=eq." . rawurlencode($user["id"])
        . "&status=eq.active"
        . "&role=eq." . rawurlencode($user["role"])
        . "&password_hash=eq."
        . rawurlencode($account["password_hash"])
        . "&select=id",
        [
            "password_hash" => $passwordHash,
            "updated_at" => date("c")
        ],
        "return=representation"
    );

    if (
        !is_array($updated["data"]) ||
        count($updated["data"]) !== 1
    ) {
        jsonResponse(
            false,
            "Account information has changed. Please try again.",
            null,
            409
        );
    }

    session_regenerate_id(true);

    jsonResponse(
        true,
        "Password changed successfully."
    );
}

        // LOGOUT
        if ($action === "logout") {

            $_SESSION = [];

            if (ini_get("session.use_cookies")) {
                $params = session_get_cookie_params();

                setcookie(
                    session_name(),
                    "",
                    time() - 42000,
                    $params["path"],
                    $params["domain"],
                    $params["secure"],
                    $params["httponly"]
                );
            }

            session_destroy();
            jsonResponse(true, "Logged out successfully.");
        }
        jsonResponse(false, "Invalid POST action.", null, 400);
    } 
    catch (Exception $e) {
        error_log("Authentication error: " . $e->getMessage());
        jsonResponse(
            false,
            "A server error occurred. Please try again.",
            null,
            500
        );
    }