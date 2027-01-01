import { test, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import SidebarAndMain from '../../src/layouts/SidebarAndMain.vue';

test('the bottom navigation switches between the player and the library', async () => {
  const wrapper = mount(SidebarAndMain);
  const current = () => wrapper.find('[aria-current="page"]').text();
  expect(current()).toBe('Player');

  await wrapper.findAll('.nav-item')[1].trigger('click');
  expect(wrapper.classes()).toContain('sidebar-visible');
  expect(current()).toBe('Library');

  await wrapper.findAll('.nav-item')[0].trigger('click');
  expect(wrapper.classes()).not.toContain('sidebar-visible');
});

test('the mini player is there only while the library covers the player', async () => {
  const wrapper = mount(SidebarAndMain, { slots: { 'mini-player': '<i class="mini" />' } });
  expect(wrapper.find('.mini').exists()).toBe(false);
  await wrapper.find('.nav-library').trigger('click');
  expect(wrapper.find('.mini').exists()).toBe(true);
  expect(document.documentElement.className).toContain('mini-player-visible');
  wrapper.unmount();
  expect(document.documentElement.className).not.toContain('mini-player-visible');
});
