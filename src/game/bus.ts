import Phaser from 'phaser';

/**
 * React → Phaser commands:
 *  'start'                      begin a defence from wave 1
 *  'pause' / 'resume' / 'quit' / 'retry'
 *  'call'                       send the next wave now (bonus gold for the time left)
 *  'upgrade' (track: Track)     upgrade the selected tower
 *  'sell'                       sell the selected tower
 *  'merge'                      pick (or cancel picking) a twin to merge the selected tower into
 *  'deselect'                   close the tower panel
 */
export const bus = new Phaser.Events.EventEmitter();
