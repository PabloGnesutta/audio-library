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
