import Plus from '../../../img/plus-circle.svg'
import Message from '../../../img/message-circle.svg'
import Home from '../../../img/home.svg'
import User from '../../../img/user.svg'
import { t } from '../../i18n/ui.js'

export const TABS = [
    { id: 'home', icon: Home, labelEn: 'Home', get label() { return t('Главная', 'Home') } },
    { id: 'add', icon: Plus, labelEn: 'Add', get label() { return t('Добавить', 'Add') } },
    { id: 'chat', icon: Message, labelEn: 'AI chat', get label() { return t('Чат с ИИ', 'AI chat') } },
    { id: 'profile', icon: User, labelEn: 'Profile', get label() { return t('Профиль', 'Profile') } }
]

export const PRIMARY_TABS = TABS.filter(tab => tab.id !== 'add')

export const MOBILE_NAV_TABS = PRIMARY_TABS

export const ADD_TAB = TABS.find(tab => tab.id === 'add')

export const TAB_PANEL_ID = tabId => `panel-${tabId}`

export const TAB_ELEMENT_ID = tabId => `tab-${tabId}`
