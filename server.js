
require('dotenv').config();

const express = require('express');
const pool = require('./database');

const app = express();

app.use(express.json());
app.use(express.static('public'));

const API_KEY = process.env.API_KEY;

// API authentication for SailPoint
const authenticateAPI = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey || apiKey !== API_KEY) {
        return res.status(401).json({
            message: 'Unauthorized: Invalid API Key'
        });
    }

    next();
};

// WELCOME API
app.get('/', (req, res) => {
    res.status(200).json({
        message: 'Employee Management API is running!',
        application: 'SailPoint Employee Management System',
        status: 'success'
    });
});

// EMPLOYEE ROUTER
const usersRouter = express.Router();

// GET ALL EMPLOYEES
usersRouter.get('/users', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM employees ORDER BY id'
        );

        res.status(200).json(result.rows);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Database error' });
    }
});

// GET EMPLOYEE BY EMPLOYEE ID
usersRouter.get('/users/:employeeId', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM employees WHERE "employeeId" = $1',
            [req.params.employeeId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        res.status(200).json(result.rows[0]);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Database error' });
    }
});

// CREATE EMPLOYEE
usersRouter.post('/users', async (req, res) => {
    const {
        employeeId, username, firstname, lastname,
        preferredName, email, company, location,
        department, employeeType, status, description
    } = req.body;

    if (!employeeId || !username) {
        return res.status(400).json({
            message: 'employeeId and username are required'
        });
    }

    try {
        const result = await pool.query(`
            INSERT INTO employees (
                "employeeId", username, firstname, lastname,
                "preferredName", email, company, location,
                department, "employeeType", status, description
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            RETURNING *
        `, [
            employeeId, username, firstname, lastname,
            preferredName, email, company, location,
            department, employeeType, status || 'active',
            description
        ]);

        res.status(201).json({
            message: 'Employee created successfully',
            employee: result.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Employee ID or username already exists'
            });
        }

        res.status(500).json({ message: 'Database error' });
    }
});

// UPDATE EMPLOYEE
usersRouter.put('/users/:employeeId', async (req, res) => {
    const employeeId = req.params.employeeId;

    const fields = [
        'username', 'firstname', 'lastname',
        'preferredName', 'email', 'company', 'location',
        'department', 'employeeType', 'status', 'description'
    ];

    try {
        const existing = await pool.query(
            'SELECT * FROM employees WHERE "employeeId" = $1',
            [employeeId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({
                message: 'Employee not found'
            });
        }

        const employee = existing.rows[0];

        for (const field of fields) {
            if (req.body[field] !== undefined) {
                employee[field] = req.body[field];
            }
        }

        const result = await pool.query(`
            UPDATE employees SET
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

        res.status(500).json({ message: 'Database error' });
    }
});

// DELETE EMPLOYEE
usersRouter.delete('/users/:employeeId', async (req, res) => {
    try {
        const result = await pool.query(
            'DELETE FROM employees WHERE "employeeId" = $1 RETURNING *',
            [req.params.employeeId]
        );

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
        res.status(500).json({ message: 'Database error' });
    }
});

// ENABLE / DISABLE EMPLOYEE
usersRouter.patch('/users/:employeeId/status', async (req, res) => {
    const { status } = req.body;

    if (!['active', 'inactive'].includes(status)) {
        return res.status(400).json({
            message: 'Status must be active or inactive'
        });
    }

    try {
        const result = await pool.query(`
            UPDATE employees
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
        res.status(500).json({ message: 'Database error' });
    }
});
// GET ALL ENTITLEMENTS
usersRouter.get('/entitlements', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name, description FROM public.entitlements ORDER BY id'
        );

        res.status(200).json(result.rows);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: 'Database error'
        });
    }
});
// PROTECTED ROUTES - SAILPOINT
app.use('/api', authenticateAPI, usersRouter);

// PUBLIC ROUTES - DASHBOARD
app.use('/dashboard-api', usersRouter);

// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
