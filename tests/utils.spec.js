import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import utils from '../src/utils.js';



describe('ReversePath', function () {

    it('should have getReversePath method', function () {
        assert.ok('getReversePath' in utils);
    });

    it('test a/b/c', function () {
        let results = utils.getReversePath('a/b/c');
        assert.strictEqual(results, '../../..');
    });
    it('test a/b/c/', function () {
        let results = utils.getReversePath('a/b/c/');
        assert.strictEqual(results, '../../../');
    });
    it('test a/b', function () {
        let results = utils.getReversePath('a/b');
        assert.strictEqual(results, '../..');
    });
    it('test a/b/', function () {
        let results = utils.getReversePath('a/b/');
        assert.strictEqual(results, '../../');
    });
    it('test a/', function () {
        let results = utils.getReversePath('a/');
        assert.strictEqual(results, '../');
    });
    it('test a', function () {
        let results = utils.getReversePath('a');
        assert.strictEqual(results, '..');
    });
    it('test /a', function () {
        let results = utils.getReversePath('/a');
        assert.strictEqual(results, '/..');
    });
    it('test /a/', function () {
        let results = utils.getReversePath('/a/');
        assert.strictEqual(results, '/../');
    });

});


describe('realpath', function () {

    it('should have realpath method', function () {
        assert.ok('realpath' in utils);
    });

    it('test /a/../c', function () {
        let results = utils.realpath('/a/../c');
        assert.strictEqual(results, '/c');
    });

    it('test /a/b/../c', function () {
        let results = utils.realpath('/a/b/../c');
        assert.strictEqual(results, '/a/c');
    });

    it('test /a/b/c/..', function () {
        let results = utils.realpath('/a/b/c/..');
        assert.strictEqual(results, '/a/b');
    });

    it('test /a/b/c/./..', function () {
        let results = utils.realpath('/a/b/c/./..');
        assert.strictEqual(results, '/a/b');
    });


});

