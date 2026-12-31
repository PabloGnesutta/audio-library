import { describe, test, expect, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import ActionMenu from '../../../../src/components/shared/menu/ActionMenu.vue';

const actions = [
  { name: 'rename', label: 'Rename', icon: 'i' },
  { name: 'delete', label: 'Delete', icon: 'i', danger: true },
];
const items = () => [...document.querySelectorAll('.menu-item')];

let wrapper;
afterEach(() => wrapper.unmount());

describe('ActionMenu', () => {
  test('opens on click, emits the chosen action and closes', async () => {
    wrapper = mount(ActionMenu, { props: { actions }, attachTo: document.body });
    expect(items()).toHaveLength(0);

    await wrapper.find('button').trigger('click');
    expect(items().map((el) => el.textContent.trim())).toEqual(['Rename', 'Delete']);

    items()[1].click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('select')).toEqual([['delete']]);
    expect(items()).toHaveLength(0);
  });

  test('clicking outside closes it without choosing anything', async () => {
    wrapper = mount(ActionMenu, { props: { actions }, attachTo: document.body });
    await wrapper.find('button').trigger('click');
    document.querySelector('.menu-backdrop').click();
    await wrapper.vm.$nextTick();
    expect(items()).toHaveLength(0);
    expect(wrapper.emitted('select')).toBeFalsy();
  });
});
