<template>
  <div class="calendarContainer" :aria-busy="!showCalendar || eventsLoading">
    <div v-if="!showCalendar" class="calendar-toolbar-skeleton" aria-hidden="true">
      <span v-for="button in 4" :key="button" />
    </div>
    <div v-else class="calendar-toolbar">
      <a-space wrap>
        <a-date-picker
          v-model:value="current"
          :disabled="!!selectable"
          format="YYYY-MM"
          picker="month"
          @change="changeDate"
          valueFormat="YYYY-MM"
        />
        <a-button @click="handleCustomPrev" :disabled="!!selectable">
          {{ $t('FullCalendar.index.397640-0') }}
        </a-button>
        <a-button @click="handleCustomToday" :disabled="!!selectable">
          {{ $t('FullCalendar.index.397640-1') }}
        </a-button>
        <a-button @click="handleCustomNext" :disabled="!!selectable">
          {{ $t('FullCalendar.index.397640-2') }}
        </a-button>
      </a-space>
      <div class="calendar-toolbar__actions">
        <span class="compareTip" v-if="eventChange">{{ $t('FullCalendar.index.397640-4') }}</span>
        <j-permission-button
          v-if="eventChange"
          type="primary"
          has-permission="system/Calendar:add"
          @click="saveCalendar"
          :loading="saving"
          :disabled="!!selectable || eventsLoading || loadError"
        >{{ $t('FullCalendar.index.397640-5') }}</j-permission-button>
        <a-button v-if="preview" type="link" @click="gotoCalendar">{{ $t('FullCalendar.index.397640-3') }}</a-button>
      </div>
    </div>
    <a-alert v-if="loadError" class="calendar-load-error" type="error" show-icon :message="$t('FullCalendar.loadFailed')">
      <template #action><a-button size="small" @click="retryLoad">{{ $t('FullCalendar.retry') }}</a-button></template>
    </a-alert>
    <div class="calendar-view">
      <FullCalendar ref="calendarEl" class="calendar" :class="{ 'calendar--pending': eventsLoading || loadError }" :options="calendarOptions">
        <template v-slot:eventContent="arg">
          <div class="event">
            <div class="decoration" :style="{ backgroundColor: arg.event.extendedProps.tagColor || arg.backgroundColor || 'var(--primary-color)' }"></div>
            <a-tooltip>
              <template #title>{{ arg.event.title }}</template>
              <div class="event-title">{{ arg.event.title }}</div>
            </a-tooltip>
            <a-button
              v-if="!selectable && !preview"
              type="text"
              class="closeBtn"
              @click="() => deleteEvent(arg)"
            >×</a-button>
          </div>
        </template>
      </FullCalendar>
      <div v-if="!loadError && (!showCalendar || eventsLoading)" class="calendar-skeleton" aria-hidden="true">
        <div class="calendar-skeleton__week">
          <span v-for="day in 7" :key="`head-${day}`" />
        </div>
        <div v-for="week in 6" :key="week" class="calendar-skeleton__week">
          <span v-for="day in 7" :key="`${week}-${day}`"><i /><i /></span>
        </div>
      </div>
    </div>
    <div
      v-if="selectable && !choiceEnd && showTips && !eventsLoading && !loadError"
      class="tips"
      :style="{ top: mouseY + 'px', left: mouseX + 20 + 'px' }"
    >
      {{ choiceStart ? $t('FullCalendar.index.397640-6') : $t('FullCalendar.index.397640-7') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import FullCalendar from '@fullcalendar/vue3'
import { useCalendarEvents, type CalendarEvents } from './useCalendarEvents'

defineOptions({ name: 'FullCalendar' })
const props = withDefaults(defineProps<{ selectable?: boolean | string; preview?: boolean }>(), { selectable: false })
const emit = defineEmits<CalendarEvents>()
const {
  saving, showCalendar, eventsLoading, loadError, retryLoad, current, mouseY, mouseX, showTips, calendarEl, choiceStart, choiceEnd,
  deleteEvent, eventChange, handleCustomPrev, handleCustomNext, handleCustomToday, saveCalendar,
  calendarOptions, changeDate, gotoCalendar, exposed
} = useCalendarEvents(props, emit)
defineExpose(exposed)
</script>
<style scoped lang="less">
.calendarContainer {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-4);
  padding: 0;
  border: 0;
  border-radius: 0;
  background: var(--bg);
}

.calendar-toolbar,
.calendar-toolbar__actions {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.calendar-toolbar__actions {
  justify-content: flex-end;
  flex: 1 1 auto;
}

.compareTip {
  min-width: 0;
  color: var(--text-color-secondary);
  overflow-wrap: anywhere;
}

.calendar-toolbar-skeleton {
  display: flex;
  gap: var(--space-2);

  span {
    width: 4rem;
    height: 2.125rem;
    border-radius: var(--r-pill);
    background: var(--shell-control-bg);
  }

  span:first-child {
    width: 9rem;
  }
}

.calendar--pending {
  visibility: hidden;
}

.calendar-load-error {
  margin-bottom: var(--space-2);
}

.calendar-skeleton {
  position: absolute;
  inset: 0;
  display: grid;
  gap: var(--space-2);
  grid-template-rows: 2.5rem repeat(6, minmax(0, 1fr));
  background: var(--bg);
}

.calendar-view {
  position: relative;
  min-width: 0;
  overflow: hidden;
}

.calendar-skeleton__week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: var(--space-2);
}

.calendar-skeleton__week > span {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--line);
  border-radius: var(--r-2);
  background: var(--bg);
}

.calendar-skeleton__week:first-child > span {
  background: var(--bg-sunken);
}

.calendar-skeleton__week > span::before,
.calendar-skeleton__week > span i {
  display: block;
  height: 0.75rem;
  border-radius: var(--r-2);
  background: linear-gradient(90deg, var(--shell-control-bg), var(--bg-sunken), var(--shell-control-bg));
  background-size: 200% 100%;
  animation: calendar-shimmer 1.5s ease-in-out infinite;
}

.calendar-skeleton__week > span::before {
  content: '';
  width: 25%;
  align-self: flex-end;
}

.calendar-skeleton__week > span i {
  width: 72%;
  margin-top: var(--space-2);
}

.calendar-skeleton__week > span i + i {
  width: 48%;
  margin-top: 0;
}

.event {
  position: relative;
  display: flex;
  min-width: 0;
  height: 2rem;
  align-items: center;
  padding: var(--space-1);
  color: var(--text-color);
}

.closeBtn {
  position: absolute;
  top: 0;
  right: 0;
  display: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-16);
}

.event:hover .closeBtn {
  display: inline-flex;
}

.decoration {
  display: inline-block;
  width: 0.25rem;
  height: 1rem;
  flex: none;
  margin: 0 var(--space-1);
  border-radius: var(--r-1);
}

.event-title {
  width: calc(100% - 1.875rem);
  overflow: hidden;
  font-size: var(--fs-14);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tips {
  position: fixed;
  z-index: var(--z-toast);
  pointer-events: none;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--r-2);
  background: var(--text-color-secondary);
  color: var(--bg);
}

:deep(.fc-highlight) {
  background-color: transparent;
}

:deep(.fc-theme-standard th),
:deep(.fc-theme-standard td),
:deep(.fc-theme-standard .fc-scrollgrid),
:deep(.fc-scrollgrid-section-body > td) {
  border: 0;
}

:deep(.fc-theme-standard td) {
  border-top: 1px solid var(--line);
}

:deep(.fc-col-header-cell-cushion),
:deep(.fc th) {
  color: var(--text-color-secondary);
}

:deep(.fc th) {
  text-align: right;
}

:deep(.fc table) {
  border-collapse: separate;
  border-spacing: var(--space-1) 0;
}

:deep(.fc-daygrid-day.fc-day-today) {
  background: transparent;
}

:deep(.fc-daygrid-day.fc-day-today .fc-daygrid-day-number) {
  width: 1.875rem;
  border-radius: var(--r-pill);
  background: var(--primary-color);
  color: var(--bg);
  text-align: center;
}

:deep(.fc-event) {
  border: 0;
  background: var(--shell-accent-sky-bg);
}

:deep(.fc-daygrid-event-harness) {
  margin: var(--space-1) var(--space-1) 0;
  border-radius: var(--r-2);
}

:deep(.fc-daygrid-day-frame) {
  min-height: 6.25rem;
  height: auto;
}

:deep(.fc-daygrid-day-frame .fc-daygrid-day-events) {
  max-height: 4.75rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

:deep(.fc-daygrid-day-events::-webkit-scrollbar-thumb),
:deep(.fc-scroller::-webkit-scrollbar-thumb) {
  border-radius: var(--r-1);
  background: var(--line);
}

:deep(.fc-scroller::-webkit-scrollbar) {
  width: 0.3125rem;
  background: var(--bg);
}

:deep(.fc-daygrid-day-number) {
  color: var(--text-color);
  font-weight: 600;
}

:deep(.fc-daygrid-day.selectedDate) {
  background: var(--shell-accent-sky-bg);
}

:deep(.selectedDate .fc-event) {
  background: var(--bg);
}

@keyframes calendar-shimmer {
  to {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .calendar-skeleton__week > span::before,
  .calendar-skeleton__week > span i {
    animation: none;
  }
}

@media (max-width: 60rem) {
  .calendar-skeleton__week > span {
    padding: var(--space-1);
  }
}
</style>
