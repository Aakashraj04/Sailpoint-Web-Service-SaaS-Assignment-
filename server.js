
require('dotenv').config();

const express = require('express');
const pool = require('./database');

const app = express();

app.use(express.json());
app.use(express.static('public'));

const API_KEY = process.env.API_KEY;

// ==========================================
// API AUTHENTICATION
// ==========================================

const authenticateAPI = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey || apiKey !== API_KEY) {
        return res.status(401).json({
            message: 'Unauthorized: Invalid API Key'
        });
    }

    next();
};

// ==========================================
// WELCOME API
// ==========================================

app.get('/', (req, res) => {
    res.status(200).json({
        message: 'Employee Management API is running!',
        application: 'SailPoint Employee Management System',
        status: 'success'
    });
});

// ==========================================
// ROUTER DECLARATIONS
// ==========================================

const usersRouter = express.Router();
const entitlementsRouter = express.Router();

// ==========================================
// GET ALL EMPLOYEES WITH ENTITLEMENTS
// ==========================================

usersRouter.get('/users', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT e.*,
                ARRAY(
                    SELECT ee."entitlementId"
                    FROM public.employee_entitlements ee
                    WHERE ee."employeeId" = e."employeeId"
                    ORDER BY ee."entitlementId"
                ) AS groups
            FROM public.employees e
            ORDER BY e.id
        `);

        res.status(200).json(result.rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// GET EMPLOYEE BY ID WITH ENTITLEMENTS
// ==========================================

usersRouter.get('/users/:employeeId', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT e.*,
                ARRAY(
                    SELECT ee."entitlementId"
                    FROM public.employee_entitlements ee
                    WHERE ee."employeeId" = e."employeeId"
                    ORDER BY ee."entitlementId"
                ) AS groups
            FROM public.employees e
            WHERE e."employeeId" = $1
        `, [req.params.employeeId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// CREATE EMPLOYEE
// ==========================================

usersRouter.post('/users', async (req, res) => {

    const {
        employeeId, username, firstname, lastname,
        preferredName, email, company, location,
        department, employeeType, status, description
    } = req.body || {};

    if (
        typeof employeeId !== 'string' ||
        !employeeId.trim() ||
        typeof username !== 'string' ||
        !username.trim()
    ) {
        return res.status(400).json({
            message: 'employeeId and username are required'
        });
    }

    try {
        const result = await pool.query(`
            INSERT INTO public.employees (
                "employeeId", username, firstname, lastname,
                "preferredName", email, company, location,
                department, "employeeType", status, description
            )
            VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, $11, $12
            )
            RETURNING *
        `, [
            employeeId, username, firstname, lastname,
            preferredName, email, company, location,
            department, employeeType, status || 'active',
            description
        ]);

        res.status(201).json({
            message: 'Employee created successfully',
            employee: {
                ...result.rows[0],
                groups: []
            }
        });

    } catch (error) {
        console.error(error);

        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Employee ID or username already exists'
            });
        }

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// UPDATE EMPLOYEE
// ==========================================

usersRouter.put('/users/:employeeId', async (req, res) => {

    const employeeId = req.params.employeeId;

    const fields = [
        'username', 'firstname', 'lastname',
        'preferredName', 'email', 'company', 'location',
        'department', 'employeeType', 'status', 'description'
    ];

    try {
        const existing = await pool.query(`
            SELECT *
            FROM public.employees
            WHERE "employeeId" = $1
        `, [employeeId]);

        if (existing.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        const employee = existing.rows[0];
        const body = req.body || {};

        for (const field of fields) {
            if (body[field] !== undefined) {
                employee[field] = body[field];
            }
        }

        const result = await pool.query(`
            UPDATE public.employees SET
                username = $1,
                firstname = $2,
                lastname = $3,
                "preferredName" = $4,
                email = $5,
                company = $6,
                location = $7,
                department = $8,
                "employeeType" = $9,
                status = $10,
                description = $11
            WHERE "employeeId" = $12
            RETURNING *
        `, [
            employee.username,
            employee.firstname,
            employee.lastname,
            employee.preferredName,
            employee.email,
            employee.company,
            employee.location,
            employee.department,
            employee.employeeType,
            employee.status,
            employee.description,
            employeeId
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json({
            message: 'Employee updated successfully',
            employee: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Employee ID or username already exists'
            });
        }

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// DELETE EMPLOYEE
// ==========================================

usersRouter.delete('/users/:employeeId', async (req, res) => {
    try {
        const result = await pool.query(`
            DELETE FROM public.employees
            WHERE "employeeId" = $1
            RETURNING *
        `, [req.params.employeeId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json({
            message: 'Employee deleted successfully'
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// ENABLE / DISABLE EMPLOYEE
// ==========================================

usersRouter.patch('/users/:employeeId/status', async (req, res) => {

    const { status } = req.body || {};

    if (!['active', 'inactive'].includes(status)) {
        return res.status(400).json({
            message: 'Status must be active or inactive'
        });
    }

    try {
        const result = await pool.query(`
            UPDATE public.employees
            SET status = $1
            WHERE "employeeId" = $2
            RETURNING *
        `, [status, req.params.employeeId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json({
            message: `Employee account ${status} successfully`,
            employee: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// GET ALL ENTITLEMENTS
// ==========================================

entitlementsRouter.get('/entitlements', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT id, name, description
            FROM public.entitlements
            ORDER BY id
        `);

        res.status(200).json(result.rows);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// GET ENTITLEMENT BY ID
// ==========================================

entitlementsRouter.get('/entitlements/:id', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT id, name, description
            FROM public.entitlements
            WHERE id = $1
        `, [req.params.id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Entitlement not found'
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: 'Database error'
        });
    }
});

// ==========================================
// ADD ENTITLEMENT TO EMPLOYEE
// ==========================================

entitlementsRouter.post(
    '/users/:employeeId/entitlements',
    async (req, res) => {

        const { employeeId } = req.params;
        const { entitlementId } = req.body || {};

        if (
            typeof entitlementId !== 'string' ||
            !entitlementId.trim()
        ) {
            return res.status(400).json({
                message: 'entitlementId is required'
            });
        }

        try {
            // Check employee existence
            const employee = await pool.query(`
                SELECT "employeeId"
                FROM public.employees
                WHERE "employeeId" = $1
            `, [employeeId]);

            if (employee.rows.length === 0) {
                return res.status(404).json({
                    message: 'Employee not found'
                });
            }

            // Check entitlement existence
            const entitlement = await pool.query(`
                SELECT id
                FROM public.entitlements
                WHERE id = $1
            `, [entitlementId]);

            if (entitlement.rows.length === 0) {
                return res.status(404).json({
                    message: 'Entitlement not found'
                });
            }

            // Assign entitlement and prevent duplicates
            const result = await pool.query(`
                INSERT INTO public.employee_entitlements (
                    "employeeId",
                    "entitlementId"
                )
                VALUES ($1, $2)
                ON CONFLICT (
                    "employeeId",
                    "entitlementId"
                )
                DO NOTHING
                RETURNING *
            `, [employeeId, entitlementId]);

            if (result.rows.length === 0) {
                return res.status(200).json({
                    message: 'Entitlement already assigned',
                    employeeId,
                    entitlementId
                });
            }

            res.status(200).json({
                message: 'Entitlement assigned successfully',
                employeeId,
                entitlementId
            });

        } catch (error) {
            console.error(error);

            if (error.code === '23503') {
                return res.status(409).json({
                    message: 'Employee or entitlement no longer exists'
                });
            }

            res.status(500).json({
                message: 'Database error'
            });
        }
    }
);

// ==========================================
// REMOVE ENTITLEMENT FROM EMPLOYEE
// ==========================================

entitlementsRouter.delete(
    '/users/:employeeId/entitlements/:id',
    async (req, res) => {

        const { employeeId, id } = req.params;

        try {
            // Check employee existence
            const employee = await pool.query(`
                SELECT "employeeId"
                FROM public.employees
                WHERE "employeeId" = $1
            `, [employeeId]);

            if (employee.rows.length === 0) {
                return res.status(404).json({
                    message: 'Employee not found'
                });
            }

            // Remove entitlement assignment
            const result = await pool.query(`
                DELETE FROM public.employee_entitlements
                WHERE "employeeId" = $1
                AND "entitlementId" = $2
                RETURNING *
            `, [employeeId, id]);

            if (result.rows.length === 0) {
                return res.status(200).json({
                    message: 'Entitlement already absent',
                    employeeId,
                    entitlementId: id
                });
            }

            res.status(200).json({
                message: 'Entitlement removed successfully',
                employeeId,
                entitlementId: id
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: 'Database error'
            });
        }
    }
);

// ==========================================
// PROTECTED ROUTES - SAILPOINT
// ==========================================

app.use(
    '/api',
    authenticateAPI,
    entitlementsRouter,
    usersRouter
);

// ==========================================
// PUBLIC ROUTES - DASHBOARD
// SYNTHETIC TEST DATA ONLY
// ==========================================

app.use('/dashboard-api', usersRouter);

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
