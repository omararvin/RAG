/**
 * Unit tests for validation utilities
 */

import { describe, it, expect } from 'vitest';
import {
  validateUrl,
  validateFilePath,
  validateSourceType,
  validateQuery,
  validateTopK,
  validateTemperature,
  validateMaxTokens,
  sanitizeText,
  validateApiKey,
} from '../src/utils/validation.js';
import { ValidationError } from '../src/utils/errors.js';

describe('Validation Utilities', () => {
  describe('validateUrl', () => {
    it('should accept valid HTTP URLs', () => {
      expect(() => validateUrl('http://example.com')).not.toThrow();
      expect(() => validateUrl('https://example.com/path')).not.toThrow();
    });

    it('should reject invalid URLs', () => {
      expect(() => validateUrl('not a url')).toThrow(ValidationError);
      expect(() => validateUrl('')).toThrow(ValidationError);
    });

    it('should reject non-http protocols', () => {
      expect(() => validateUrl('ftp://example.com')).toThrow(ValidationError);
      expect(() => validateUrl('file:///etc/passwd')).toThrow(ValidationError);
    });
  });

  describe('validateFilePath', () => {
    it('should accept valid file paths', () => {
      expect(() => validateFilePath('./data/file.pdf')).not.toThrow();
      expect(() => validateFilePath('data/file.pdf')).not.toThrow();
    });

    it('should reject path traversal attempts', () => {
      expect(() => validateFilePath('../../../etc/passwd')).toThrow(ValidationError);
      expect(() => validateFilePath('data/../../../etc/passwd')).toThrow(ValidationError);
    });

    it('should reject empty paths', () => {
      expect(() => validateFilePath('')).toThrow(ValidationError);
    });
  });

  describe('validateSourceType', () => {
    it('should accept valid source types', () => {
      expect(() => validateSourceType('pdf')).not.toThrow();
      expect(() => validateSourceType('video')).not.toThrow();
      expect(() => validateSourceType('web')).not.toThrow();
    });

    it('should reject invalid source types', () => {
      expect(() => validateSourceType('invalid')).toThrow(ValidationError);
      expect(() => validateSourceType('')).toThrow(ValidationError);
    });
  });

  describe('validateQuery', () => {
    it('should accept valid queries', () => {
      expect(() => validateQuery('What is RAG?')).not.toThrow();
      expect(() => validateQuery('A simple query')).not.toThrow();
    });

    it('should reject empty queries', () => {
      expect(() => validateQuery('')).toThrow(ValidationError);
      expect(() => validateQuery('   ')).toThrow(ValidationError);
    });

    it('should reject queries that are too long', () => {
      const longQuery = 'a'.repeat(10001);
      expect(() => validateQuery(longQuery)).toThrow(ValidationError);
    });
  });

  describe('validateTopK', () => {
    it('should accept valid topK values', () => {
      expect(() => validateTopK(1)).not.toThrow();
      expect(() => validateTopK(10)).not.toThrow();
      expect(() => validateTopK(100)).not.toThrow();
    });

    it('should reject invalid topK values', () => {
      expect(() => validateTopK(0)).toThrow(ValidationError);
      expect(() => validateTopK(101)).toThrow(ValidationError);
      expect(() => validateTopK(-1)).toThrow(ValidationError);
      expect(() => validateTopK(1.5)).toThrow(ValidationError);
    });
  });

  describe('validateTemperature', () => {
    it('should accept valid temperature values', () => {
      expect(() => validateTemperature(0)).not.toThrow();
      expect(() => validateTemperature(0.5)).not.toThrow();
      expect(() => validateTemperature(1.0)).not.toThrow();
      expect(() => validateTemperature(2.0)).not.toThrow();
    });

    it('should reject invalid temperature values', () => {
      expect(() => validateTemperature(-0.1)).toThrow(ValidationError);
      expect(() => validateTemperature(2.1)).toThrow(ValidationError);
    });
  });

  describe('validateMaxTokens', () => {
    it('should accept valid maxTokens values', () => {
      expect(() => validateMaxTokens(1)).not.toThrow();
      expect(() => validateMaxTokens(1000)).not.toThrow();
      expect(() => validateMaxTokens(100000)).not.toThrow();
    });

    it('should reject invalid maxTokens values', () => {
      expect(() => validateMaxTokens(0)).toThrow(ValidationError);
      expect(() => validateMaxTokens(100001)).toThrow(ValidationError);
      expect(() => validateMaxTokens(-1)).toThrow(ValidationError);
      expect(() => validateMaxTokens(1.5)).toThrow(ValidationError);
    });
  });

  describe('sanitizeText', () => {
    it('should remove null bytes', () => {
      const text = 'Hello\0World';
      expect(sanitizeText(text)).toBe('HelloWorld');
    });

    it('should remove control characters', () => {
      const text = 'Hello\x00\x01\x02World';
      expect(sanitizeText(text)).toBe('HelloWorld');
    });

    it('should trim excessive whitespace', () => {
      const text = '  Hello    World  ';
      expect(sanitizeText(text)).toBe('Hello World');
    });

    it('should handle empty strings', () => {
      expect(sanitizeText('')).toBe('');
    });
  });

  describe('validateApiKey', () => {
    it('should accept valid API keys', () => {
      expect(() => validateApiKey('sk-1234567890abcdef', 'Test Service')).not.toThrow();
    });

    it('should reject empty API keys', () => {
      expect(() => validateApiKey('', 'Test Service')).toThrow(ValidationError);
    });

    it('should reject API keys that are too short', () => {
      expect(() => validateApiKey('short', 'Test Service')).toThrow(ValidationError);
    });
  });
});

