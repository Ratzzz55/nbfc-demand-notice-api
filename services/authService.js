const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const config = require('../src/config');

class AuthService {
  constructor() {
    // In a real application, this would be stored in a database
    // For demo purposes, using hardcoded credentials
    this.users = [
      {
        id: 1,
        username: 'nbfc_user',
        password: bcrypt.hashSync('nbfc_password123', 10), // Default password
        role: 'api_user'
      },
      {
        id: 2,
        username: 'admin',
        password: bcrypt.hashSync('admin123', 10), // Admin password
        role: 'admin'
      }
    ];
  }

  async authenticate(username, password) {
    try {
      // Find user by username
      const user = this.users.find(u => u.username === username);
      
      if (!user) {
        return {
          success: false,
          message: 'User not found'
        };
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password);
      
      if (!isValidPassword) {
        return {
          success: false,
          message: 'Invalid password'
        };
      }

      // Generate JWT token
      const token = jwt.sign(
        {
          userId: user.id,
          username: user.username,
          role: user.role
        },
        config.jwt.secret,
        {
          expiresIn: config.jwt.expiresIn
        }
      );

      return {
        success: true,
        token: token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        }
      };

    } catch (error) {
      console.error('Authentication error:', error);
      return {
        success: false,
        message: 'Authentication service error'
      };
    }
  }

  async verifyToken(token) {
    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      return decoded;
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new Error('Token expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new Error('Invalid token');
      } else {
        throw new Error('Token verification failed');
      }
    }
  }

  async createUser(username, password, role = 'api_user') {
    try {
      // Check if user already exists
      const existingUser = this.users.find(u => u.username === username);
      
      if (existingUser) {
        return {
          success: false,
          message: 'User already exists'
        };
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);
      
      // Create new user
      const newUser = {
        id: this.users.length + 1,
        username: username,
        password: hashedPassword,
        role: role
      };

      this.users.push(newUser);

      return {
        success: true,
        message: 'User created successfully',
        user: {
          id: newUser.id,
          username: newUser.username,
          role: newUser.role
        }
      };

    } catch (error) {
      console.error('Create user error:', error);
      return {
        success: false,
        message: 'Failed to create user'
      };
    }
  }

  getUsers() {
    // Return users without passwords
    return this.users.map(user => ({
      id: user.id,
      username: user.username,
      role: user.role
    }));
  }
}

module.exports = new AuthService();

